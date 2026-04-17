const BLOCK_TYPE_NAMES: Record<number, string> = {
  1: "Page",
  2: "Text",
  3: "Heading1",
  4: "Heading2",
  5: "Heading3",
  6: "Heading4",
  7: "Heading5",
  8: "Heading6",
  12: "Bullet",
  13: "Ordered",
  14: "Code",
  15: "Quote",
  17: "Todo",
  22: "Divider",
  23: "File",
  27: "Image",
  31: "Table",
  32: "TableCell",
};

const UNSUPPORTED_SIMPLE_CREATE_TYPES = new Set([31, 32]);

export type AnyBlock = Record<string, unknown> & {
  block_id?: string;
  block_type?: number;
  parent_id?: string;
};

export function cleanBlocksForCreate(blocks: AnyBlock[]) {
  const skipped: string[] = [];
  const cleaned = blocks
    .filter((block) => {
      if (block.block_type && UNSUPPORTED_SIMPLE_CREATE_TYPES.has(block.block_type)) {
        skipped.push(BLOCK_TYPE_NAMES[block.block_type] ?? `type_${block.block_type}`);
        return false;
      }
      return true;
    })
    .map((block) => {
      const { block_id: _blockId, parent_id: _parentId, ...rest } = block;
      return rest;
    });

  return { blocks: cleaned, skipped };
}

export function splitMarkdown(markdown: string, maxChars = 7000): string[] {
  if (markdown.length <= maxChars) return [markdown];

  const headingChunks = splitByHeadings(markdown);
  const chunks: string[] = [];
  for (const chunk of headingChunks) {
    chunks.push(...splitBySize(chunk, maxChars));
  }
  return chunks.filter((chunk) => chunk.trim().length > 0);
}

function splitByHeadings(markdown: string): string[] {
  const lines = markdown.split("\n");
  const chunks: string[] = [];
  let current: string[] = [];
  let inFence = false;

  for (const line of lines) {
    if (/^(`{3,}|~{3,})/.test(line)) inFence = !inFence;
    if (!inFence && /^#{1,2}\s/.test(line) && current.length > 0) {
      chunks.push(current.join("\n"));
      current = [];
    }
    current.push(line);
  }

  if (current.length > 0) chunks.push(current.join("\n"));
  return chunks;
}

function splitBySize(markdown: string, maxChars: number): string[] {
  if (markdown.length <= maxChars) return [markdown];

  const lines = markdown.split("\n");
  const chunks: string[] = [];
  let current: string[] = [];
  let currentLength = 0;
  let inFence = false;

  for (const line of lines) {
    if (/^(`{3,}|~{3,})/.test(line)) inFence = !inFence;
    const lineLength = line.length + 1;
    if (current.length > 0 && currentLength + lineLength > maxChars && !inFence) {
      chunks.push(current.join("\n"));
      current = [];
      currentLength = 0;
    }
    current.push(line);
    currentLength += lineLength;
  }

  if (current.length > 0) chunks.push(current.join("\n"));
  if (chunks.length > 1) return chunks;

  const hardChunks: string[] = [];
  for (let i = 0; i < markdown.length; i += maxChars) {
    hardChunks.push(markdown.slice(i, i + maxChars));
  }
  return hardChunks;
}
