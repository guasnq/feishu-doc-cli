export type TextStats = {
  total_chars: number;
  non_whitespace_chars: number;
  cjk_ideographs: number;
  ascii_words: number;
  lines: number;
};

export function normalizePlainText(input: string): string {
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200b\u200c\u200d\ufeff]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function buildTextStats(input: string): TextStats {
  const normalized = normalizePlainText(input);
  const chars = [...normalized];
  const nonWhitespace = chars.filter((char) => !/\s/u.test(char));
  const cjk = chars.filter((char) => /\p{Script=Han}/u.test(char));
  const asciiWords = normalized.match(/[A-Za-z]+(?:['-][A-Za-z]+)*/g) ?? [];

  return {
    total_chars: chars.length,
    non_whitespace_chars: nonWhitespace.length,
    cjk_ideographs: cjk.length,
    ascii_words: asciiWords.length,
    lines: normalized.length === 0 ? 0 : normalized.split("\n").length,
  };
}
