export type OutputOptions = {
  json?: boolean;
};

export function printResult(data: unknown, options: OutputOptions = {}) {
  if (options.json !== false) {
    process.stdout.write(`${JSON.stringify(data, null, 2)}\n`);
    return;
  }
  process.stdout.write(`${String(data)}\n`);
}

export function fail(error: unknown): never {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`错误：${message}\n`);
  process.exit(1);
}
