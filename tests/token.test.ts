import { describe, expect, it } from "vitest";
import { parseFeishuToken } from "../src/feishu/token.js";

describe("parseFeishuToken", () => {
  it("parses docx urls", () => {
    expect(parseFeishuToken("https://example.feishu.cn/docx/ABC123xyz?from=from_copylink")).toEqual({
      kind: "docx",
      token: "ABC123xyz",
    });
  });

  it("parses wiki urls", () => {
    expect(parseFeishuToken("https://example.feishu.cn/wiki/WIKItoken123")).toEqual({
      kind: "wiki",
      token: "WIKItoken123",
    });
  });

  it("accepts raw tokens with explicit fallback kind", () => {
    expect(parseFeishuToken("RAW_TOKEN", "docx")).toEqual({
      kind: "docx",
      token: "RAW_TOKEN",
    });
  });
});
