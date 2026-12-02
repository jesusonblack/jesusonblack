import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { GlobalFonts, type SKRSContext2D, createCanvas } from "@napi-rs/canvas";
import { PATHS } from "../config.js";
import type { Passage, Theme } from "../types.js";
import { type Token, tokenize, wrapLines } from "./layout.js";
import { PALETTES } from "./theme.js";

/** Slide geometry and type scale, matching the approved design. */
export const SLIDE = {
  width: 1080,
  feedHeight: 1350, // 4:5 feed post
  storyHeight: 1920, // 9:16 story
  margin: 96,
  maxLineWidth: 830, // keeps a ragged right edge
  maxTextHeight: Math.trunc(1350 * 0.62),
  maxFontSize: 92,
  minFontSize: 52,
  lineHeight: 1.08,
  labelSize: 34,
  labelGap: 1.45,
  labelTracking: 5,
  jpegQuality: 95,
} as const;

const FONT = {
  regular: "Arauto Regular",
  medium: "Arauto Medium",
  bold: "Arauto SemiBold",
} as const;

let fontsLoaded = false;

function loadFonts(): void {
  if (fontsLoaded) return;
  GlobalFonts.registerFromPath(join(PATHS.fonts, "InstrumentSans-Regular.ttf"), FONT.regular);
  GlobalFonts.registerFromPath(join(PATHS.fonts, "InstrumentSans-Medium.ttf"), FONT.medium);
  GlobalFonts.registerFromPath(join(PATHS.fonts, "InstrumentSans-SemiBold.ttf"), FONT.bold);
  fontsLoaded = true;
}

const font = (size: number, family: string): string => `${size}px "${family}"`;

export interface TextLayout {
  fontSize: number;
  lines: Token[][];
  /** Height of the text block from the first line's top to the last baseline. */
  height: number;
  fits: boolean;
}

/** Picks the largest font size, in steps of 2, at which the text fits the text box. */
export function layoutText(text: string, boldPhrases: readonly string[]): TextLayout {
  loadFonts();
  const ctx = createCanvas(1, 1).getContext("2d");
  const tokens = tokenize(text, boldPhrases);
  let size: number = SLIDE.maxFontSize;
  for (;;) {
    const measure = (s: string, bold: boolean) => {
      ctx.font = font(size, bold ? FONT.bold : FONT.regular);
      return ctx.measureText(s).width;
    };
    const lines = wrapLines(tokens, measure, SLIDE.maxLineWidth);
    ctx.font = font(size, FONT.regular);
    const ascent = Math.trunc(ctx.measureText("Hg").fontBoundingBoxAscent);
    const height = Math.trunc(size * SLIDE.lineHeight) * (lines.length - 1) + ascent;
    if (height <= SLIDE.maxTextHeight) return { fontSize: size, lines, height, fits: true };
    if (size <= SLIDE.minFontSize) return { fontSize: size, lines, height, fits: false };
    size -= 2;
  }
}

/** Whether the text fits the slide at the minimum font size or larger. */
export const fitsSlide = (text: string, boldPhrases: readonly string[] = []): boolean =>
  layoutText(text, boldPhrases).fits;

function drawTracked(
  ctx: SKRSContext2D,
  text: string,
  x: number,
  y: number,
  tracking: number,
): void {
  let cursor = x;
  for (const ch of text) {
    ctx.fillText(ch, cursor, y);
    cursor += ctx.measureText(ch).width + tracking;
  }
}

export interface SlideSpec {
  text: string;
  label: string;
  boldPhrases: readonly string[];
  theme: Theme;
  height?: number;
}

/** Draws one slide: plain background, text with bold highlights, grey caps label below. */
export function renderSlide(spec: SlideSpec): Buffer {
  const height = spec.height ?? SLIDE.feedHeight;
  const palette = PALETTES[spec.theme];
  const layout = layoutText(spec.text, spec.boldPhrases);
  const lineStep = Math.trunc(layout.fontSize * SLIDE.lineHeight);
  const labelGap = Math.trunc(layout.fontSize * SLIDE.labelGap);
  const blockHeight = layout.height + labelGap + 32;
  const top = (height - blockHeight) / 2 - height * 0.03;

  const canvas = createCanvas(SLIDE.width, height);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, SLIDE.width, height);
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = palette.text;

  ctx.font = font(layout.fontSize, FONT.regular);
  const ascent = Math.trunc(ctx.measureText("Hg").fontBoundingBoxAscent);
  const space = ctx.measureText(" ").width;
  let y = top + ascent;
  for (const line of layout.lines) {
    let x: number = SLIDE.margin;
    for (const { word, bold } of line) {
      ctx.font = font(layout.fontSize, bold ? FONT.bold : FONT.regular);
      ctx.fillText(word, x, y);
      x += ctx.measureText(word).width + space;
    }
    y += lineStep;
  }

  ctx.font = font(SLIDE.labelSize, FONT.medium);
  ctx.fillStyle = palette.label;
  drawTracked(
    ctx,
    spec.label.toUpperCase(),
    SLIDE.margin,
    y - lineStep + labelGap,
    SLIDE.labelTracking,
  );

  return canvas.toBuffer("image/jpeg", SLIDE.jpegQuality);
}

function save(buffer: Buffer, path: string): string {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, buffer);
  return path;
}

/** Slide 1 of the carousel: the passage, labelled with its reference. */
export const renderPassageSlide = (passage: Passage, theme: Theme, path: string): string =>
  save(
    renderSlide({ text: passage.text, label: passage.reference, boldPhrases: passage.bold, theme }),
    path,
  );

/** Slide 2 of the carousel: the reflection. The label stays in Portuguese, like the posts. */
export const renderReflectionSlide = (passage: Passage, theme: Theme, path: string): string =>
  save(
    renderSlide({
      text: passage.reflection,
      label: "Reflexão",
      boldPhrases: passage.reflectionBold,
      theme,
    }),
    path,
  );

/** 9:16 story with the passage. The tag goes through the API only; nothing is drawn for it. */
export const renderStory = (passage: Passage, theme: Theme, path: string): string =>
  save(
    renderSlide({
      text: passage.text,
      label: passage.reference,
      boldPhrases: passage.bold,
      theme,
      height: SLIDE.storyHeight,
    }),
    path,
  );
