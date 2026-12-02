import { readFileSync } from "node:fs";
import { PATHS } from "../config.js";
import type { Passage, Theme } from "../types.js";

export function loadPassages(path: string = PATHS.passages): Passage[] {
  const passages = JSON.parse(readFileSync(path, "utf-8")) as Passage[];
  if (!Array.isArray(passages) || passages.length === 0) {
    throw new Error(`No passages found in ${path}.`);
  }
  return passages;
}

/** Post caption. The translation credit follows the BKJ 1611 quoting terms. */
export const caption = (passage: Passage): string => `${passage.reference} (BKJ1611)`;

/**
 * Theme of the post at a given feed position, where `postsSoFar` is how many posts the
 * account already has. Alternating every post gives a perfect checkerboard on a
 * three-column grid: 1st dark, 2nd light, 3rd dark...
 */
export const themeForPosition = (postsSoFar: number): Theme =>
  postsSoFar % 2 === 0 ? "dark" : "light";
