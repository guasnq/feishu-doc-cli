export type FeishuTokenKind = "docx" | "wiki" | "file" | "folder";

export type ParsedFeishuToken = {
  kind: FeishuTokenKind;
  token: string;
};

const URL_PATTERNS: Array<[FeishuTokenKind, RegExp]> = [
  ["docx", /\/docx\/([A-Za-z0-9]+)/],
  ["wiki", /\/wiki\/([A-Za-z0-9]+)/],
  ["file", /\/file\/([A-Za-z0-9]+)/],
  ["folder", /\/folder\/([A-Za-z0-9]+)/],
];

export function parseFeishuToken(input: string, fallbackKind?: FeishuTokenKind): ParsedFeishuToken {
  const trimmed = input.trim();
  for (const [kind, pattern] of URL_PATTERNS) {
    const match = trimmed.match(pattern);
    if (match?.[1]) {
      return { kind, token: match[1] };
    }
  }

  if (!fallbackKind) {
    throw new Error(`无法从输入中识别飞书 token，请传入完整链接或指定类型：${input}`);
  }

  return { kind: fallbackKind, token: trimmed };
}
