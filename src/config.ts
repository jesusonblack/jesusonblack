import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ConfigError } from "./errors.js";
import type { AppConfig } from "./types.js";

/** Repository root (works from src/ with tsx and from dist/ after the build). */
export const ROOT_DIR = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const PATHS = {
  config: join(ROOT_DIR, "arauto.config.json"),
  passages: join(ROOT_DIR, "data", "passages.json"),
  state: join(ROOT_DIR, "state", "state.json"),
  fonts: join(ROOT_DIR, "assets", "fonts"),
  posts: join(ROOT_DIR, "posts"),
  preview: join(ROOT_DIR, "preview"),
} as const;

/** Warn when this many unpublished passages are left (one week at two posts a day). */
export const LOW_STOCK_THRESHOLD = 14;

/** A scheduled run may start this early and wait for the exact slot minute. */
export const MAX_EARLY_START_MINUTES = 20;

/** A post or story at most this long before the slot counts as covering it. */
export const SLOT_TOLERANCE_MINUTES = 15;

export function loadConfig(path: string = PATHS.config): AppConfig {
  const config = JSON.parse(readFileSync(path, "utf-8")) as AppConfig;
  validateConfig(config);
  return config;
}

export function validateConfig(config: AppConfig): void {
  const { schedule } = config;
  if (!schedule?.times?.length || !schedule.times.every((t) => /^\d{2}:\d{2}$/.test(t))) {
    throw new ConfigError('schedule.times must be a list of "HH:MM" strings.');
  }
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: schedule.timezone });
  } catch {
    throw new ConfigError(`Unknown time zone: ${schedule.timezone}`);
  }
  if (!/^v\d+\.\d+$/.test(config.graphApiVersion)) {
    throw new ConfigError('graphApiVersion must look like "v24.0".');
  }
}

export interface Secrets {
  /** Non-expiring Facebook Page token with Instagram publishing permissions. */
  igToken: string;
  /** Instagram business account id. Optional: looked up from the Page when missing. */
  igUserId: string | null;
  /** "owner/name", used to build public image URLs. */
  repository: string | null;
}

export function readSecrets(env: NodeJS.ProcessEnv = process.env): Secrets {
  return {
    igToken: (env.IG_TOKEN ?? "").trim(),
    igUserId: (env.IG_USER_ID ?? "").trim() || null,
    repository: (env.GITHUB_REPOSITORY ?? "").trim() || null,
  };
}
