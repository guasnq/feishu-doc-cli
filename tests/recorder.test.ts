import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RunRecorder } from "../src/recorder.js";

describe("RunRecorder", () => {
  it("records write operations as json files", async () => {
    const dir = mkdtempSync(join(tmpdir(), "feishu-doc-runs-"));
    const recorder = new RunRecorder({ rootDir: dir, enabled: true });
    const file = await recorder.record({
      action: "doc.append",
      target: "doc_token",
      request: { markdown: "hello" },
      before: [{ block_id: "a" }],
      after: [{ block_id: "a" }, { block_id: "b" }],
      result: { inserted: 1 },
    });

    expect(file).toMatch(/doc\.append/);
    const saved = JSON.parse(readFileSync(file!, "utf8"));
    expect(saved.diff.blockCountBefore).toBe(1);
    expect(saved.diff.blockCountAfter).toBe(2);
    expect(saved.diff.blockCountDelta).toBe(1);
  });
});
