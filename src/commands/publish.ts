import { join } from "node:path";
import { LOW_STOCK_THRESHOLD, SLOT_TOLERANCE_MINUTES } from "../config.js";
import { caption, themeForPosition } from "../content/passages.js";
import type { AgentContext } from "../context.js";
import { GraphApiError } from "../errors.js";
import { renderPassageSlide, renderReflectionSlide } from "../render/renderer.js";
import { slotFilePrefix, slotKey, targetSlot } from "../schedule.js";
import type { Passage } from "../types.js";
import { formatZoned, minutes } from "../utils/time.js";
import { ensureStory } from "./story.js";

export interface PublishOptions {
  /** Publish right away, outside the schedule and ignoring the master switch. */
  force: boolean;
}

/**
 * Publishes the next passage as a two-slide carousel (passage + reflection), then its story.
 *
 * Feed and duplicate rules:
 * - The theme comes from the account's own post count, so the checkerboard survives failures.
 * - If the latest post already covers this slot, nothing is posted again (only the story is ensured).
 * - Passages go in order; when the list runs out it starts over and warns.
 */
export async function publish(ctx: AgentContext, { force }: PublishOptions): Promise<void> {
  const { config, logger, passages } = ctx;
  const tz = config.schedule.timezone;
  if (!config.enabled && !force) {
    logger.info("Posting is disabled in arauto.config.json (enabled: false). Nothing to do.");
    return;
  }
  const now = ctx.now();
  const slot = force ? now : targetSlot(now, config.schedule);
  if (!slot) {
    logger.info("Outside every posting window. Nothing to do.");
    return;
  }

  const instagram = ctx.instagram();
  const account = await instagram.account();
  logger.info(
    `Account @${account.username} has ${account.mediaCount} posts. Target slot: ${formatZoned(slot, tz, "DD/MM HH:mm")}.`,
  );

  const coversSlot = (date: Date) =>
    date.getTime() >= slot.getTime() - minutes(SLOT_TOLERANCE_MINUTES);
  let latest = await instagram.latestPost(account.id);
  if (!force && latest && coversSlot(latest.publishedAt)) {
    logger.info(
      `This slot already has a post (${formatZoned(latest.publishedAt, tz, "DD/MM HH:mm")}).`,
    );
    await ensureStory(ctx, account.id, slot);
    return;
  }

  const state = ctx.state.read();
  const passageAt = (i: number): Passage => passages[i] as Passage;
  let index = state.next % passages.length;
  // The post went out but the state was never saved: move on to the next passage.
  if (latest?.caption.includes(caption(passageAt(index)))) {
    logger.info(`${passageAt(index).reference} was already published; moving on.`);
    index = (index + 1) % passages.length;
  }
  if (state.next >= passages.length && index === state.next % passages.length) {
    logger.warn(
      "The passage list ran out and started over. Add new passages to data/passages.json.",
    );
  }
  const passage = passageAt(index);
  const theme = themeForPosition(account.mediaCount);

  const base = join(
    ctx.paths.posts,
    `${slotFilePrefix(slot, tz)}_${String(index + 1).padStart(3, "0")}`,
  );
  const files = [`${base}_1.jpg`, `${base}_2.jpg`] as const;
  renderPassageSlide(passage, theme, files[0]);
  renderReflectionSlide(passage, theme, files[1]);
  const sha = await ctx.images.commitAndPush(
    [...files],
    `chore(posts): add images for post ${index + 1}, ${passage.reference} (${theme})`,
  );
  const urls = files.map((f) => ctx.images.rawUrl(sha, f));
  for (const url of urls) await ctx.waitForUrl(url);

  const waitMs = slot.getTime() - ctx.now().getTime();
  if (waitMs > 0) {
    logger.info(`Waiting ${Math.round(waitMs / 1000)} s until ${formatZoned(slot, tz, "HH:mm")}.`);
    await ctx.sleep(waitMs);
    latest = await instagram.latestPost(account.id);
    if (!force && latest && coversSlot(latest.publishedAt)) {
      logger.info("Another run already posted this slot.");
      return;
    }
  }

  logger.info(`Publishing post #${account.mediaCount + 1}: ${passage.reference} on ${theme}.`);
  let mediaId: string;
  try {
    mediaId = await instagram.publishCarousel(account.id, urls, caption(passage));
  } catch (error) {
    // The publish may have gone through even though the response failed: check first.
    if (!(error instanceof GraphApiError)) throw error;
    await ctx.sleep(20_000);
    latest = await instagram.latestPost(account.id);
    if (latest?.caption.includes(caption(passage)) && coversSlot(latest.publishedAt)) {
      mediaId = latest.id;
    } else {
      throw error;
    }
  }
  logger.info(`Published (id ${mediaId}).`);

  state.next = index + 1;
  state.history.push({
    index: index + 1,
    reference: passage.reference,
    theme,
    feedPosition: account.mediaCount + 1,
    slot: slotKey(slot, tz),
    mediaId,
  });
  ctx.state.write(state);
  await ctx.images.commitAndPush(
    [ctx.state.path],
    `chore(state): record post ${index + 1}, ${passage.reference}`,
  );
  await ensureStory(ctx, account.id, slot);

  const remaining = passages.length - (index + 1);
  if (remaining <= LOW_STOCK_THRESHOLD) {
    logger.warn(
      `${remaining} new passages left in data/passages.json. After that the list starts over.`,
    );
  }
}
