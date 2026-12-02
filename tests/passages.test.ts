import { describe, expect, it } from "vitest";
import { caption, loadPassages, themeForPosition } from "../src/content/passages.js";
import { fitsSlide } from "../src/render/renderer.js";

const passages = loadPassages();

describe("data/passages.json", () => {
  it("has unique references", () => {
    const refs = passages.map((p) => p.reference);
    expect(new Set(refs).size).toBe(refs.length);
  });

  it.each(passages.map((p) => [p.reference, p] as const))("%s is valid", (_ref, p) => {
    for (const phrase of p.bold) expect(p.text).toContain(phrase);
    for (const phrase of p.reflectionBold) expect(p.reflection).toContain(phrase);
    expect(fitsSlide(p.text, p.bold)).toBe(true);
    expect(fitsSlide(p.reflection, p.reflectionBold)).toBe(true);
  });
});

describe("feed rules", () => {
  it("alternates themes as a checkerboard", () => {
    expect([0, 1, 2, 3].map(themeForPosition)).toEqual(["dark", "light", "dark", "light"]);
  });

  it("credits the translation in the caption", () => {
    expect(caption(passages[0] as (typeof passages)[number])).toBe("Mateus 11:28-30 (BKJ1611)");
  });
});
