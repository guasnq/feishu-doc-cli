import { describe, expect, it } from "vitest";
import { cleanBlocksForCreate, splitMarkdown } from "../src/feishu/blocks.js";

describe("block helpers", () => {
  it("drops table/table-cell blocks from simple create calls", () => {
    const result = cleanBlocksForCreate([
      { block_id: "a", block_type: 2, parent_id: "p" },
      { block_id: "t", block_type: 31 },
      { block_id: "c", block_type: 32 },
    ]);

    expect(result.blocks).toEqual([{ block_type: 2 }]);
    expect(result.skipped).toEqual(["Table", "TableCell"]);
  });

  it("splits markdown without breaking fenced code blocks when possible", () => {
    const chunks = splitMarkdown("# A\ntext\n```ts\n" + "x".repeat(20) + "\n```\n## B\ntext", 25);
    expect(chunks.length).toBeGreaterThan(1);
    expect(chunks.join("\n")).toContain("```ts");
  });
});
