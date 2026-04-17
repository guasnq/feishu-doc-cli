import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

type RecordInput = {
  action: string;
  target: string;
  request: unknown;
  before?: unknown[];
  after?: unknown[];
  result?: unknown;
};

type RecorderOptions = {
  rootDir: string;
  enabled: boolean;
};

export class RunRecorder {
  constructor(private readonly options: RecorderOptions) {}

  async record(input: RecordInput): Promise<string | undefined> {
    if (!this.options.enabled) return undefined;

    await mkdir(this.options.rootDir, { recursive: true });
    const now = new Date();
    const stamp = now.toISOString().replace(/[:.]/g, "-");
    const safeAction = input.action.replace(/[^a-zA-Z0-9._-]/g, "_");
    const file = join(this.options.rootDir, `${stamp}-${safeAction}.json`);
    const payload = {
      time: now.toISOString(),
      ...input,
      diff: buildDiff(input.before, input.after),
    };
    await writeFile(file, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
    return file;
  }
}

function buildDiff(before?: unknown[], after?: unknown[]) {
  const blockCountBefore = before?.length ?? null;
  const blockCountAfter = after?.length ?? null;
  return {
    blockCountBefore,
    blockCountAfter,
    blockCountDelta:
      blockCountBefore === null || blockCountAfter === null
        ? null
        : blockCountAfter - blockCountBefore,
  };
}
