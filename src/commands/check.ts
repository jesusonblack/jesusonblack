import type { AgentContext } from "../context.js";
import { formatZoned } from "../utils/time.js";

/** Verifies the token and the account without publishing anything. */
export async function check(ctx: AgentContext): Promise<void> {
  const { logger, passages, config } = ctx;
  const instagram = ctx.instagram();
  const account = await instagram.account();
  const latest = await instagram.latestPost(account.id);
  logger.info(
    `Token OK. Account @${account.username} (${account.id}), ${account.mediaCount} posts.`,
  );
  if (latest) {
    logger.info(
      `Latest post: ${formatZoned(latest.publishedAt, config.schedule.timezone, "DD/MM/YYYY HH:mm")}.`,
    );
  }
  const { next } = ctx.state.read();
  logger.info(
    `Next passage: ${(next % passages.length) + 1} of ${passages.length}; ${Math.max(0, passages.length - next)} new ones left.`,
  );
}
