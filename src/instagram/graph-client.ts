import { GraphApiError } from "../errors.js";
import type { Logger } from "../logger.js";
import { sleep } from "../utils/time.js";

type Params = Record<string, string | number>;

interface GraphErrorBody {
  message?: string;
  code?: number;
  error_subcode?: number;
  is_transient?: boolean;
}

/** Error codes Meta documents as temporary (rate limits, service hiccups). */
const TRANSIENT_CODES = new Set([1, 2, 4, 17, 32, 613]);
const TOKEN_EXPIRED_CODE = 190;

export interface GraphClientOptions {
  token: string;
  version: string;
  logger: Logger;
  baseUrl?: string;
  /** Delay before retry n (1-based). Tests pass a zero delay. */
  retryDelayMs?: (attempt: number) => number;
}

/** Minimal Instagram Graph API client with retries on transient failures. */
export class GraphClient {
  private readonly baseUrl: string;
  private readonly retryDelayMs: (attempt: number) => number;

  constructor(private readonly options: GraphClientOptions) {
    if (!options.token) {
      throw new GraphApiError("The IG_TOKEN repository secret is not set.");
    }
    this.baseUrl = `${options.baseUrl ?? "https://graph.facebook.com"}/${options.version}`;
    this.retryDelayMs = options.retryDelayMs ?? ((attempt) => 15_000 * attempt);
  }

  get<T>(path: string, params: Params = {}, attempts = 4): Promise<T> {
    return this.request<T>("GET", path, params, attempts);
  }

  post<T>(path: string, params: Params = {}, attempts = 4): Promise<T> {
    return this.request<T>("POST", path, params, attempts);
  }

  private async request<T>(
    method: "GET" | "POST",
    path: string,
    params: Params,
    attempts: number,
  ): Promise<T> {
    const body = new URLSearchParams(
      Object.entries(params).map(([k, v]) => [k, String(v)] as [string, string]),
    );
    const url = method === "GET" ? `${this.baseUrl}/${path}?${body}` : `${this.baseUrl}/${path}`;
    const init: RequestInit = {
      method,
      headers: { Authorization: `Bearer ${this.options.token}` },
      signal: AbortSignal.timeout(60_000),
      ...(method === "POST" ? { body } : {}),
    };

    for (let attempt = 1; ; attempt++) {
      let error: GraphErrorBody;
      let transient: boolean;
      try {
        const response = await fetch(url, init);
        const data = (await response.json()) as T & { error?: GraphErrorBody };
        if (response.ok && !data.error) return data;
        error = data.error ?? { message: `HTTP ${response.status}` };
        transient =
          response.status >= 500 ||
          Boolean(error.is_transient) ||
          TRANSIENT_CODES.has(error.code ?? -1);
      } catch (e) {
        error = { message: e instanceof Error ? e.name : String(e) };
        transient = true;
      }

      const message = `${method} ${path}: ${error.message} (code ${error.code}, subcode ${error.error_subcode})`;
      if (error.code === TOKEN_EXPIRED_CODE) {
        throw new GraphApiError(
          `${message}. The token expired or was revoked: generate a new Page token and update the IG_TOKEN secret.`,
          error.code,
          error.error_subcode,
        );
      }
      if (!transient || attempt >= attempts) {
        throw new GraphApiError(message, error.code, error.error_subcode);
      }
      this.options.logger.info(`Temporary error, retrying (${attempt}/${attempts}): ${message}`);
      await sleep(this.retryDelayMs(attempt));
    }
  }
}
