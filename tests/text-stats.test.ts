import { describe, expect, it } from "vitest";
import { buildTextStats, normalizePlainText } from "../src/utils/text-stats.js";

describe("text stats", () => {
  it("separates total chars, non-whitespace chars, and CJK ideographs", () => {
    const stats = buildTextStats("你好， world!\n\n第二段 123");

    expect(stats.total_chars).toBe(19);
    expect(stats.non_whitespace_chars).toBe(15);
    expect(stats.cjk_ideographs).toBe(5);
    expect(stats.ascii_words).toBe(1);
  });

  it("normalizes zero-width characters and repeated blank lines", () => {
    expect(normalizePlainText("A\u200b\n\n\nB\r\nC")).toBe("A\n\nB\nC");
  });
});
