import { describe, expect, it } from "vitest";
import { check } from "../src/commands/check.js";
import { preview } from "../src/commands/preview.js";
import { publish } from "../src/commands/publish.js";
import { createTestContext } from "./helpers/context.js";

describe("publish", () => {
  it("waits for the slot, posts the carousel and the tagged story, and records both", async () => {
    const t = createTestContext({ now: "2026-12-02T08:55:00Z" });
    await publish(t.ctx, { force: false });

    expect(t.instagram.posts).toHaveLength(1);
    expect(t.instagram.posts[0]?.caption).toBe("Salmos 1:1 (BKJ1611)");
    expect(t.instagram.posts[0]?.publishedAt.toISOString()).toBe("2026-12-02T09:00:00.000Z");
    expect(t.instagram.stories).toHaveLength(1);
    expect(t.instagram.stories[0]?.tag).toBe("nferdica");
    expect(t.instagram.stories[0]?.imageUrl).toMatch(/2026-12-02_0600_001_story\.jpg$/);

    const state = t.ctx.state.read();
    expect(state.next).toBe(1);
    expect(state.history[0]).toMatchObject({
      index: 1,
      theme: "dark",
      feedPosition: 1,
      slot: "2026-12-02 06:00",
      mediaId: "media1",
      storyId: "story1",
    });
  });

  it("alternates the theme from the account's post count", async () => {
    const t = createTestContext({ now: "2026-12-02T08:55:00Z" });
    await publish(t.ctx, { force: false });
    t.setNow("2026-12-02T20:55:00Z");
    await publish(t.ctx, { force: false });
    expect(t.ctx.state.read().history.map((h) => h.theme)).toEqual(["dark", "light"]);
  });

  it("does not post twice for the same slot, and posts the story only once", async () => {
    const t = createTestContext({ now: "2026-12-02T08:55:00Z" });
    await publish(t.ctx, { force: false });
    t.setNow("2026-12-02T09:15:00Z");
    await publish(t.ctx, { force: false });
    expect(t.instagram.posts).toHaveLength(1);
    expect(t.instagram.stories).toHaveLength(1);
  });

  it("publishes a missing story on a later run for the same slot", async () => {
    const t = createTestContext({ now: "2026-12-02T08:55:00Z", config: {} });
    t.ctx.config.stories.enabled = false;
    await publish(t.ctx, { force: false });
    t.ctx.config.stories.enabled = true;
    t.setNow("2026-12-02T09:15:00Z");
    await publish(t.ctx, { force: false });
    expect(t.instagram.stories).toHaveLength(1);
    expect(t.ctx.state.read().history[0]?.storyId).toBe("story1");
  });

  it("moves on when the post went out but the state was lost", async () => {
    const t = createTestContext({ now: "2026-12-02T20:55:00Z" });
    t.instagram.posts.push({
      id: "old",
      caption: "Salmos 1:1 (BKJ1611)",
      publishedAt: new Date("2026-12-02T09:00:00Z"),
    });
    await publish(t.ctx, { force: false });
    expect(t.instagram.posts.at(-1)?.caption).toBe("Salmos 2:1 (BKJ1611)");
    expect(t.ctx.state.read().next).toBe(2);
  });

  it("does nothing outside the posting windows or when disabled", async () => {
    const outside = createTestContext({ now: "2026-12-02T15:00:00Z" });
    await publish(outside.ctx, { force: false });
    const disabled = createTestContext({ now: "2026-12-02T08:55:00Z", config: { enabled: false } });
    await publish(disabled.ctx, { force: false });
    expect(outside.instagram.posts).toHaveLength(0);
    expect(disabled.instagram.posts).toHaveLength(0);
  });

  it("publishes right away in 'now' mode", async () => {
    const t = createTestContext({ now: "2026-12-02T15:00:00Z" });
    await publish(t.ctx, { force: true });
    expect(t.instagram.posts).toHaveLength(1);
  });

  it("starts the list over when it runs out", async () => {
    const t = createTestContext({ now: "2026-12-02T08:55:00Z", state: { next: 3, history: [] } });
    await publish(t.ctx, { force: false });
    expect(t.instagram.posts[0]?.caption).toBe("Salmos 1:1 (BKJ1611)");
  });
});

describe("preview and check", () => {
  it("renders 6 posts with 2 slides each", async () => {
    const t = createTestContext();
    const files = await preview(t.ctx);
    expect(files).toHaveLength(12);
    expect(files[0]).toMatch(/1_dark_Salmos_1-1_1\.jpg$/);
    expect(files[2]).toMatch(/2_light_/);
  });

  it("checks the account without publishing", async () => {
    const t = createTestContext();
    await check(t.ctx);
    expect(t.instagram.posts).toHaveLength(0);
  });
});
