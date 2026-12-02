import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadImage } from "@napi-rs/canvas";
import { describe, expect, it } from "vitest";
import { layoutText, renderPassageSlide, renderStory } from "../src/render/renderer.js";
import type { Passage } from "../src/types.js";
import { PASSAGES } from "./helpers/context.js";

const passage = PASSAGES[0] as Passage;

const dir = mkdtempSync(join(tmpdir(), "arauto-render-"));

describe("renderer", () => {
  it("renders a 1080x1350 feed slide", async () => {
    const image = await loadImage(renderPassageSlide(passage, "dark", join(dir, "a.jpg")));
    expect([image.width, image.height]).toEqual([1080, 1350]);
  });

  it("renders a 1080x1920 story", async () => {
    const image = await loadImage(renderStory(passage, "light", join(dir, "s.jpg")));
    expect([image.width, image.height]).toEqual([1080, 1920]);
  });

  it("uses the largest font size for short text", () => {
    expect(layoutText("Curto.", []).fontSize).toBe(92);
  });
});
