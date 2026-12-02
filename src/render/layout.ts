/** A word of the text and whether it is drawn in bold. */
export interface Token {
  word: string;
  bold: boolean;
}

/** Width of `text` at a given weight, in pixels. */
export type MeasureFn = (text: string, bold: boolean) => number;

const isAlphanumeric = (ch: string): boolean => /[\p{L}\p{N}]/u.test(ch);

/**
 * Splits text on spaces and marks a word bold when every letter of it falls inside one of
 * the highlighted phrases (punctuation next to the phrase does not count).
 */
export function tokenize(text: string, boldPhrases: readonly string[]): Token[] {
  const marked = new Array<boolean>(text.length).fill(false);
  for (const phrase of boldPhrases) {
    const start = text.indexOf(phrase);
    if (start < 0) continue;
    for (let k = start; k < start + phrase.length; k++) marked[k] = true;
  }
  const tokens: Token[] = [];
  let cursor = 0;
  for (const word of text.split(" ")) {
    const start = text.indexOf(word, cursor);
    const letters: boolean[] = [];
    for (let k = start; k < start + word.length; k++) {
      if (isAlphanumeric(text[k] ?? "")) letters.push(marked[k] ?? false);
    }
    tokens.push({ word, bold: letters.length > 0 && letters.every(Boolean) });
    cursor = start + word.length;
  }
  return tokens;
}

/** Greedy line wrap, then pulls a word down so the last line is never a single word. */
export function wrapLines(
  tokens: readonly Token[],
  measure: MeasureFn,
  maxWidth: number,
): Token[][] {
  const lines: Token[][] = [];
  const space = measure(" ", false);
  let current: Token[] = [];
  let width = 0;
  for (const token of tokens) {
    const w = measure(token.word, token.bold);
    const added = current.length === 0 ? w : space + w;
    if (current.length > 0 && width + added > maxWidth) {
      lines.push(current);
      current = [token];
      width = w;
    } else {
      current.push(token);
      width += added;
    }
  }
  if (current.length > 0) lines.push(current);

  const last = lines.at(-1);
  const previous = lines.at(-2);
  if (last && previous && last.length === 1 && previous.length > 2) {
    last.unshift(previous.pop() as Token);
  }
  return lines;
}
