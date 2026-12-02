import type { InstagramService } from "./instagram/instagram-service.js";
import type { Logger } from "./logger.js";
import type { StateStore } from "./storage/state-store.js";
import type { AppConfig, Passage } from "./types.js";

/** Where post images are committed so Instagram can download them. */
export interface ImageHost {
  commitAndPush(files: string[], message: string): Promise<string>;
  rawUrl(sha: string, file: string): string;
}

/** Everything a command needs. Built once in index.ts; tests build their own. */
export interface AgentContext {
  config: AppConfig;
  passages: Passage[];
  logger: Logger;
  state: StateStore;
  /** Created lazily: preview works without a token. */
  instagram: () => InstagramService;
  images: ImageHost;
  waitForUrl: (url: string) => Promise<void>;
  now: () => Date;
  sleep: (ms: number) => Promise<void>;
  paths: { posts: string; preview: string };
}
