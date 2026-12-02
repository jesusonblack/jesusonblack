import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentContext } from "../../src/context.js";
import type { InstagramService } from "../../src/instagram/instagram-service.js";
import { Logger } from "../../src/logger.js";
import { StateStore } from "../../src/storage/state-store.js";
import type { AgentState, AppConfig, Passage } from "../../src/types.js";

export const CONFIG: AppConfig = {
  enabled: true,
  schedule: { times: ["06:00", "18:00"], timezone: "America/Sao_Paulo", maxDelayMinutes: 180 },
  graphApiVersion: "v24.0",
  stories: { enabled: true, tagUsername: "nferdica" },
};

export const PASSAGES: Passage[] = [1, 2, 3].map((n) => ({
  reference: `Salmos ${n}:1`,
  text: `Texto da passagem ${n}, curto o bastante para caber.`,
  bold: ["curto o bastante"],
  reflection: `Reflexão ${n}.`,
  reflectionBold: [],
  source: `KJF PSA ${n}:1`,
}));

interface Published {
  id: string;
  caption: string;
  publishedAt: Date;
}

/** In-memory stand-in for the Instagram account. */
export class FakeInstagram {
  posts: Published[] = [];
  stories: { id: string; publishedAt: Date; imageUrl: string; tag: string | null }[] = [];
  constructor(private readonly clock: () => Date) {}

  async account() {
    return { id: "ig1", username: "jesusonblack", mediaCount: this.posts.length };
  }
  async latestPost() {
    return this.posts.at(-1) ?? null;
  }
  async activeStories() {
    return this.stories.map(({ id, publishedAt }) => ({ id, publishedAt }));
  }
  async publishCarousel(_account: string, _urls: string[], caption: string) {
    const id = `media${this.posts.length + 1}`;
    this.posts.push({ id, caption, publishedAt: this.clock() });
    return id;
  }
  async publishStory(_account: string, imageUrl: string, tag: string | null) {
    const id = `story${this.stories.length + 1}`;
    this.stories.push({ id, publishedAt: this.clock(), imageUrl, tag });
    return id;
  }
}

export interface TestContext {
  ctx: AgentContext;
  instagram: FakeInstagram;
  commits: { files: string[]; message: string }[];
  setNow: (iso: string) => void;
  dir: string;
}

export function createTestContext(
  options: { now?: string; state?: AgentState; config?: Partial<AppConfig> } = {},
): TestContext {
  const dir = mkdtempSync(join(tmpdir(), "arauto-"));
  const statePath = join(dir, "state.json");
  writeFileSync(statePath, JSON.stringify(options.state ?? { next: 0, history: [] }));
  let now = new Date(options.now ?? "2026-12-02T08:55:00Z");
  const instagram = new FakeInstagram(() => now);
  const commits: TestContext["commits"] = [];
  const ctx: AgentContext = {
    config: { ...CONFIG, ...options.config },
    passages: PASSAGES,
    logger: new Logger("America/Sao_Paulo"),
    state: new StateStore(statePath),
    instagram: () => instagram as unknown as InstagramService,
    images: {
      commitAndPush: async (files, message) => {
        commits.push({ files, message });
        return `sha${commits.length}`;
      },
      rawUrl: (sha, file) => `https://raw.example/${sha}/${file}`,
    },
    waitForUrl: async () => {},
    now: () => now,
    sleep: async (ms) => {
      now = new Date(now.getTime() + ms);
    },
    paths: { posts: join(dir, "posts"), preview: join(dir, "preview") },
  };
  return {
    ctx,
    instagram,
    commits,
    setNow: (iso) => {
      now = new Date(iso);
    },
    dir,
  };
}
