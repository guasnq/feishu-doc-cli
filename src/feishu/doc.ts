import type { FeishuClient } from "./client.js";
import { assertOk } from "./client.js";
import { cleanBlocksForCreate, splitMarkdown, type AnyBlock } from "./blocks.js";
import { buildTextStats } from "../utils/text-stats.js";

type ConvertResult = {
  blocks: AnyBlock[];
  firstLevelBlockIds: string[];
};

export class FeishuDocService {
  constructor(private readonly client: FeishuClient) {}

  async info(documentId: string) {
    const res = assertOk(
      await this.client.docx.document.get({
        path: { document_id: documentId },
      }),
    );
    return res.data?.document;
  }

  async read(documentId: string) {
    const [info, raw, blocks] = await Promise.all([
      this.info(documentId),
      this.rawContent(documentId),
      this.listBlocks(documentId),
    ]);
    return {
      info,
      content: raw,
      stats: buildTextStats(raw),
      block_count: blocks.blocks.length,
    };
  }

  async stats(documentId: string) {
    const raw = await this.rawContent(documentId);
    return {
      stats: buildTextStats(raw),
      note: {
        total_chars: "原始字符数，包含标点、空格、换行",
        non_whitespace_chars: "去掉空格和换行后的字符数，仍包含标点和数字",
        cjk_ideographs: "只统计中日韩汉字，最接近中文语境里的“多少字”",
        ascii_words: "英文单词数",
      },
    };
  }

  async rawContent(documentId: string) {
    const res = assertOk(
      await this.client.docx.document.rawContent({
        path: { document_id: documentId },
      }),
    );
    return res.data?.content ?? "";
  }

  async listBlocks(documentId: string) {
    const res = assertOk(
      await this.client.docx.documentBlock.list({
        path: { document_id: documentId },
      }),
    );
    return { blocks: res.data?.items ?? [] };
  }

  async getBlock(documentId: string, blockId: string) {
    const res = assertOk(
      await this.client.docx.documentBlock.get({
        path: { document_id: documentId, block_id: blockId },
      }),
    );
    return { block: res.data?.block };
  }

  async create(title: string, options: { folderToken?: string; markdown?: string } = {}) {
    const res = assertOk(
      await this.client.docx.document.create({
        data: {
          title,
          folder_token: options.folderToken,
        },
      }),
    );
    const documentId = res.data?.document?.document_id;
    if (!documentId) throw new Error("创建文档成功，但飞书没有返回 document_id");
    if (options.markdown?.trim()) {
      await this.appendMarkdown(documentId, options.markdown);
    }
    return { document: res.data?.document };
  }

  async appendMarkdown(documentId: string, markdown: string, options: { parentBlockId?: string } = {}) {
    const inserted = [];
    const skipped = [];
    for (const chunk of splitMarkdown(markdown)) {
      const converted = await this.convertMarkdown(chunk);
      const result = await this.insertConverted(documentId, converted, {
        parentBlockId: options.parentBlockId,
      });
      inserted.push(...result.children);
      skipped.push(...result.skipped);
    }
    return { inserted_count: inserted.length, inserted, skipped };
  }

  async writeMarkdown(documentId: string, markdown: string) {
    const before = await this.listBlocks(documentId);
    await this.clearDocument(documentId, before.blocks);
    const result = await this.appendMarkdown(documentId, markdown);
    return { cleared_count: Math.max(0, before.blocks.length - 1), ...result };
  }

  async insertMarkdown(
    documentId: string,
    markdown: string,
    options: { parentBlockId?: string; index?: number } = {},
  ) {
    const converted = await this.convertMarkdown(markdown);
    return this.insertConverted(documentId, converted, options);
  }

  async updateBlockText(documentId: string, blockId: string, content: string) {
    assertOk(
      await this.client.docx.documentBlock.patch({
        path: { document_id: documentId, block_id: blockId },
        data: {
          update_text_elements: {
            elements: [{ text_run: { content } }],
          },
        },
      }),
    );
    return { success: true, block_id: blockId };
  }

  async deleteBlock(documentId: string, blockId: string) {
    const blockRes = await this.getBlock(documentId, blockId);
    const parentId = (blockRes.block as { parent_id?: string } | undefined)?.parent_id ?? documentId;
    const childrenRes = assertOk(
      await this.client.docx.documentBlockChildren.get({
        path: { document_id: documentId, block_id: parentId },
      }),
    );
    const items = childrenRes.data?.items ?? [];
    const index = items.findIndex((item: { block_id?: string }) => item.block_id === blockId);
    if (index < 0) throw new Error(`找不到要删除的块：${blockId}`);

    assertOk(
      await this.client.docx.documentBlockChildren.batchDelete({
        path: { document_id: documentId, block_id: parentId },
        data: { start_index: index, end_index: index + 1 },
      }),
    );
    return { success: true, deleted_block_id: blockId };
  }

  async createTable(
    documentId: string,
    values: string[][],
    options: { parentBlockId?: string; index?: number } = {},
  ) {
    const markdown = values.map((row) => `| ${row.join(" | ")} |`).join("\n");
    const divider = `| ${values[0]?.map(() => "---").join(" | ") || "---"} |`;
    const tableMarkdown = values.length > 0 ? `${markdown.split("\n")[0]}\n${divider}\n${markdown.split("\n").slice(1).join("\n")}` : "|  |\n| --- |";
    return this.insertMarkdown(documentId, tableMarkdown, options);
  }

  async writeTableCells(documentId: string, tableBlockId: string, values: string[][]) {
    if (!values.length || !values[0]?.length) {
      throw new Error("values 必须是非空二维数组");
    }

    const table = await this.getBlock(documentId, tableBlockId);
    const tableBlock = table.block as {
      block_type?: number;
      table?: { property?: { row_size?: number; column_size?: number }; cells?: string[] };
    };
    if (tableBlock?.block_type !== 31) throw new Error("table_block_id 不是表格块");

    const rows = tableBlock.table?.property?.row_size;
    const cols = tableBlock.table?.property?.column_size;
    const cellIds = tableBlock.table?.cells ?? [];
    if (!rows || !cols || cellIds.length === 0) {
      throw new Error("表格块没有返回 cells，无法直接写单元格");
    }

    let written = 0;
    for (let row = 0; row < Math.min(values.length, rows); row++) {
      for (let col = 0; col < Math.min(values[row]?.length ?? 0, cols); col++) {
        const cellId = cellIds[row * cols + col];
        if (!cellId) continue;
        await this.replaceBlockChildrenWithMarkdown(documentId, cellId, values[row]?.[col] ?? "");
        written++;
      }
    }

    return { success: true, table_block_id: tableBlockId, cells_written: written, table_size: { rows, cols } };
  }

  async insertTableRow(documentId: string, tableBlockId: string, rowIndex = -1) {
    return this.patchTable(documentId, tableBlockId, { insert_table_row: { row_index: rowIndex } });
  }

  async insertTableColumn(documentId: string, tableBlockId: string, columnIndex = -1) {
    return this.patchTable(documentId, tableBlockId, { insert_table_column: { column_index: columnIndex } });
  }

  async deleteTableRows(documentId: string, tableBlockId: string, rowStart: number, rowCount = 1) {
    return this.patchTable(documentId, tableBlockId, {
      delete_table_rows: { row_start_index: rowStart, row_end_index: rowStart + rowCount },
    });
  }

  async deleteTableColumns(documentId: string, tableBlockId: string, columnStart: number, columnCount = 1) {
    return this.patchTable(documentId, tableBlockId, {
      delete_table_columns: { column_start_index: columnStart, column_end_index: columnStart + columnCount },
    });
  }

  async mergeTableCells(
    documentId: string,
    tableBlockId: string,
    rowStart: number,
    rowEnd: number,
    columnStart: number,
    columnEnd: number,
  ) {
    return this.patchTable(documentId, tableBlockId, {
      merge_table_cells: {
        row_start_index: rowStart,
        row_end_index: rowEnd,
        column_start_index: columnStart,
        column_end_index: columnEnd,
      },
    });
  }

  private async convertMarkdown(markdown: string): Promise<ConvertResult> {
    const res = assertOk(
      await this.client.docx.document.convert({
        data: { content_type: "markdown", content: markdown },
      }),
    );
    return {
      blocks: (res.data?.blocks ?? []) as AnyBlock[],
      firstLevelBlockIds: res.data?.first_level_block_ids ?? [],
    };
  }

  private async insertConverted(
    documentId: string,
    converted: ConvertResult,
    options: { parentBlockId?: string; index?: number } = {},
  ) {
    const parentBlockId = options.parentBlockId ?? documentId;

    if (converted.blocks.some((block) => block.block_type === 31 || block.block_type === 32)) {
      const descendants = converted.blocks
        .filter((block) => typeof block.block_type === "number")
        .map(({ parent_id: _parentId, ...block }) => block) as never;
      const res = assertOk(
        await this.client.docx.documentBlockDescendant.create({
          path: { document_id: documentId, block_id: parentBlockId },
          data: {
            children_id: converted.firstLevelBlockIds,
            descendants,
            index: options.index ?? -1,
          },
        }),
      );
      return { children: res.data?.children ?? [], skipped: [] };
    }

    const { blocks, skipped } = cleanBlocksForCreate(converted.blocks);
    const children = [];
    for (const [offset, block] of blocks.entries()) {
      const res = assertOk(
        await this.client.docx.documentBlockChildren.create({
          path: { document_id: documentId, block_id: parentBlockId },
          data: {
            children: [block as never],
            ...(options.index !== undefined ? { index: options.index + offset } : {}),
          },
        }),
      );
      children.push(...(res.data?.children ?? []));
    }
    return { children, skipped };
  }

  private async clearDocument(documentId: string, blocks?: unknown[]) {
    const allBlocks = blocks ?? (await this.listBlocks(documentId)).blocks;
    const topLevel = allBlocks.filter(
      (block) =>
        (block as { parent_id?: string; block_type?: number }).parent_id === documentId &&
        (block as { block_type?: number }).block_type !== 1,
    );
    if (topLevel.length === 0) return { deleted_count: 0 };

    assertOk(
      await this.client.docx.documentBlockChildren.batchDelete({
        path: { document_id: documentId, block_id: documentId },
        data: { start_index: 0, end_index: topLevel.length },
      }),
    );
    return { deleted_count: topLevel.length };
  }

  private async replaceBlockChildrenWithMarkdown(documentId: string, blockId: string, markdown: string) {
    const childrenRes = assertOk(
      await this.client.docx.documentBlockChildren.get({
        path: { document_id: documentId, block_id: blockId },
      }),
    );
    const existingChildren = childrenRes.data?.items ?? [];
    if (existingChildren.length > 0) {
      assertOk(
        await this.client.docx.documentBlockChildren.batchDelete({
          path: { document_id: documentId, block_id: blockId },
          data: { start_index: 0, end_index: existingChildren.length },
        }),
      );
    }
    return this.insertMarkdown(documentId, markdown, { parentBlockId: blockId });
  }

  private async patchTable(documentId: string, tableBlockId: string, data: Record<string, unknown>) {
    const res = assertOk(
      await this.client.docx.documentBlock.patch({
        path: { document_id: documentId, block_id: tableBlockId },
        data,
      }),
    );
    return { success: true, table_block_id: tableBlockId, block: res.data?.block };
  }
}
