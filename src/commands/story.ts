import { join } from "node:path";
import { SLOT_TOLERANCE_MINUTES } from "../config.js";
import type { AgentContext } from "../context.js";
import { renderStory } from "../render/renderer.js";
import { slotFilePrefix, slotKey } from "../schedule.js";
import { minutes } from "../utils/time.js";

/**
 * Publishes the story of this slot's post when stories are on and it is still missing.
 * Safe to call repeatedly: it checks the state and the account's active stories first.
 */
export async function ensureStory(ctx: AgentContext, accountId: string, slot: Date): Promise<void> {
  const { config, logger, passages } = ctx;
  if (!config.stories.enabled) return;
  const tz = config.schedule.timezone;
  const state = ctx.state.read();
  const last = state.history.at(-1);
  if (!last || last.slot !== slotKey(slot, tz) || last.storyId) return;

  const instagram = ctx.instagram();
  let storyId: string | undefined;
  try {
    const stories = await instagram.activeStories(accountId);
    storyId = stories.find(
      (s) => s.publishedAt.getTime() >= slot.getTime() - minutes(SLOT_TOLERANCE_MINUTES),
    )?.id;
  } catch (error) {
    logger.info(`Could not read the active stories (${(error as Error).message}).`);
  }

  if (!storyId) {
    const passage = passages.find((p) => p.reference === last.reference);
    if (!passage) throw new Error(`Passage ${last.reference} is no longer in data/passages.json.`);
    const file = join(
      ctx.paths.posts,
      `${slotFilePrefix(slot, tz)}_${String(last.index).padStart(3, "0")}_story.jpg`,
    );
    renderStory(passage, last.theme, file);
    const sha = await ctx.images.commitAndPush(
      [file],
      `chore(posts): add story image for post ${last.index}, ${passage.reference}`,
    );
    const url = ctx.images.rawUrl(sha, file);
    await ctx.waitForUrl(url);
    logger.info(`Publishing the story of ${passage.reference}.`);
    storyId = await instagram.publishStory(accountId, url, config.stories.tagUsername);
  }
  logger.info(`Story published (id ${storyId}).`);

  last.storyId = storyId;
  ctx.state.write(state);
  await ctx.images.commitAndPush(
    [ctx.state.path],
    `chore(state): record story of post ${last.index}, ${last.reference}`,
  );
}
