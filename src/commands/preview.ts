import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { themeForPosition } from "../content/passages.js";
import type { AgentContext } from "../context.js";
import { renderPassageSlide, renderReflectionSlide } from "../render/renderer.js";

const PREVIEW_POSTS = 6;

const fileSafe = (reference: string): string => reference.replace(/ /g, "_").replace(/:/g, "-");

/** Renders the next posts (both slides each) with the themes they will get, without publishing. */
export async function preview(ctx: AgentContext): Promise<string[]> {
  const { logger, passages } = ctx;
  mkdirSync(ctx.paths.preview, { recursive: true });
  const next = ctx.state.read().next;

  let postsSoFar = 0;
  if (process.env.IG_TOKEN) {
    try {
      postsSoFar = (await ctx.instagram().account()).mediaCount;
    } catch (error) {
      logger.info(`Could not read the account (${(error as Error).message}); using position 0.`);
    }
  }

  const files: string[] = [];
  for (let i = 0; i < PREVIEW_POSTS; i++) {
    const passage = passages[(next + i) % passages.length] as (typeof passages)[number];
    const theme = themeForPosition(postsSoFar + i);
    const base = join(ctx.paths.preview, `${i + 1}_${theme}_${fileSafe(passage.reference)}`);
    files.push(renderPassageSlide(passage, theme, `${base}_1.jpg`));
    files.push(renderReflectionSlide(passage, theme, `${base}_2.jpg`));
  }
  logger.info(
    `Preview saved to preview/ from passage ${(next % passages.length) + 1}, feed position ${postsSoFar + 1}.`,
  );
  return files;
}
