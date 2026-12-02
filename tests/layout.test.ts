import { describe, expect, it } from "vitest";
import { tokenize, wrapLines } from "../src/render/layout.js";

describe("tokenize", () => {
  it("bolds words whose letters all fall inside a phrase, ignoring punctuation", () => {
    const tokens = tokenize("e eu vos darei descanso. Tomai", ["eu vos darei descanso"]);
    expect(tokens.filter((t) => t.bold).map((t) => t.word)).toEqual([
      "eu",
      "vos",
      "darei",
      "descanso.",
    ]);
  });

  it("does not bold partially highlighted words", () => {
    expect(tokenize("sobrecarregados agora", ["sobre"])[0]?.bold).toBe(false);
  });
});

describe("wrapLines", () => {
  const measure = (s: string) => s.length * 10;

  it("wraps at the maximum width", () => {
    const lines = wrapLines(tokenize("aa bb cc dd", []), measure, 50);
    expect(lines.map((l) => l.map((t) => t.word).join(" "))).toEqual(["aa bb", "cc dd"]);
  });

  it("never leaves a single word on the last line", () => {
    const lines = wrapLines(tokenize("aa bb cc dd", []), measure, 80);
    expect(lines.map((l) => l.map((t) => t.word).join(" "))).toEqual(["aa bb", "cc dd"]);
  });
});
