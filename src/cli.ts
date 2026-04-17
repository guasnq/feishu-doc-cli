#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { Command } from "commander";
import { DEFAULT_CONFIG_PATH, ensureConfigDir, loadConfig } from "./config.js";
import { createFeishuClient } from "./feishu/client.js";
import { FeishuDocService } from "./feishu/doc.js";
import { FeishuDriveService } from "./feishu/drive.js";
import { FeishuPermService } from "./feishu/perm.js";
import { parseFeishuToken } from "./feishu/token.js";
import { FeishuWikiService } from "./feishu/wiki.js";
import { fail, printResult } from "./output.js";
import { RunRecorder } from "./recorder.js";

type GlobalOptions = {
  config?: string;
  json?: boolean;
  noRecord?: boolean;
};

const program = new Command();

program
  .name("feishu-doc")
  .description("独立飞书/Lark 文档 CLI，供 Hermes、Codex、OpenClaw 等 Agent 调用")
  .version("0.1.0")
  .option("-c, --config <path>", `配置文件路径，默认 ${DEFAULT_CONFIG_PATH}`)
  .option("--no-json", "用非 JSON 格式输出")
  .option("--no-record", "写操作不记录快照");

program
  .command("config")
  .description("查看配置状态")
  .argument("[action]", "check 或 init", "check")
  .action((action: string) =>
    run(async () => {
      if (action === "init") {
        ensureConfigDir(globalOptions().config);
        printResult({
          config_path: globalOptions().config ?? DEFAULT_CONFIG_PATH,
          next: "写入 app_id/app_secret，或设置 FEISHU_APP_ID/FEISHU_APP_SECRET 环境变量",
          example: {
            app_id: "cli_xxx",
            app_secret: "xxx",
            domain: "https://open.feishu.cn",
          },
        });
        return;
      }

      const config = loadConfig({ configPath: globalOptions().config });
      printResult({
        ok: true,
        config_path: globalOptions().config ?? DEFAULT_CONFIG_PATH,
        app_id: mask(config.credentials.appId),
        app_secret: mask(config.credentials.appSecret),
        domain: config.domain,
        runs_dir: config.runsDir,
        record_writes: config.recordWrites,
      });
    }),
  );

const doc = program.command("doc").description("新版飞书文档 docx 操作");

doc
  .command("read")
  .argument("<doc>", "docx 链接或 document_id")
  .description("读取标题、纯文本和块数量")
  .action((input: string) =>
    run(async () => {
      const service = services().doc;
      const token = parseFeishuToken(input, "docx").token;
      printResult(await service.read(token), outputOptions());
    }),
  );

doc
  .command("stats")
  .argument("<doc>", "docx 链接或 document_id")
  .description("统计文档字符数。区分总字符、去空白字符、中文汉字数")
  .action((input: string) =>
    run(async () => {
      const token = parseFeishuToken(input, "docx").token;
      printResult(await services().doc.stats(token), outputOptions());
    }),
  );

doc
  .command("blocks")
  .argument("<doc>", "docx 链接或 document_id")
  .description("列出文档块")
  .action((input: string) =>
    run(async () => {
      const token = parseFeishuToken(input, "docx").token;
      printResult(await services().doc.listBlocks(token), outputOptions());
    }),
  );

doc
  .command("block")
  .argument("<doc>", "docx 链接或 document_id")
  .argument("<block_id>", "块 ID")
  .description("读取单个块")
  .action((input: string, blockId: string) =>
    run(async () => {
      const token = parseFeishuToken(input, "docx").token;
      printResult(await services().doc.getBlock(token, blockId), outputOptions());
    }),
  );

doc
  .command("create")
  .requiredOption("--title <title>", "文档标题")
  .option("--folder <folder_token>", "目标文件夹 token")
  .option("--file <markdown_file>", "创建后写入 Markdown 文件")
  .option("--text <markdown>", "创建后写入 Markdown 文本")
  .description("创建文档，可顺带写入 Markdown")
  .action((options: { title: string; folder?: string; file?: string; text?: string }) =>
    run(async () => {
      const markdown = readInput(options);
      printResult(
        await services().doc.create(options.title, {
          folderToken: options.folder,
          markdown,
        }),
        outputOptions(),
      );
    }),
  );

doc
  .command("append")
  .argument("<doc>", "docx 链接或 document_id")
  .option("--file <markdown_file>", "Markdown 文件")
  .option("--text <markdown>", "Markdown 文本")
  .option("--parent <block_id>", "父块 ID，默认文档根块")
  .description("追加 Markdown 到文档末尾或指定父块")
  .action((input: string, options: { file?: string; text?: string; parent?: string }) =>
    runWrite("doc.append", input, { options }, async (service, token) =>
      service.appendMarkdown(token, requiredInput(options), { parentBlockId: options.parent }),
    ),
  );

doc
  .command("write")
  .argument("<doc>", "docx 链接或 document_id")
  .option("--file <markdown_file>", "Markdown 文件")
  .option("--text <markdown>", "Markdown 文本")
  .description("清空正文后重写整篇文档。会记录写前/写后快照")
  .action((input: string, options: { file?: string; text?: string }) =>
    runWrite("doc.write", input, { options }, async (service, token) =>
      service.writeMarkdown(token, requiredInput(options)),
    ),
  );

doc
  .command("insert")
  .argument("<doc>", "docx 链接或 document_id")
  .option("--file <markdown_file>", "Markdown 文件")
  .option("--text <markdown>", "Markdown 文本")
  .option("--parent <block_id>", "父块 ID，默认文档根块")
  .option("--index <number>", "插入位置，默认末尾", parseInt)
  .description("插入 Markdown 到指定位置")
  .action((input: string, options: { file?: string; text?: string; parent?: string; index?: number }) =>
    runWrite("doc.insert", input, { options }, async (service, token) =>
      service.insertMarkdown(token, requiredInput(options), {
        parentBlockId: options.parent,
        index: options.index,
      }),
    ),
  );

doc
  .command("update-block")
  .argument("<doc>", "docx 链接或 document_id")
  .argument("<block_id>", "块 ID")
  .option("--text <text>", "替换后的文本")
  .option("--file <file>", "从文件读取替换文本")
  .description("替换文本块内容")
  .action((input: string, blockId: string, options: { text?: string; file?: string }) =>
    runWrite("doc.update-block", input, { blockId, options }, async (service, token) =>
      service.updateBlockText(token, blockId, requiredInput(options)),
    ),
  );

doc
  .command("delete-block")
  .argument("<doc>", "docx 链接或 document_id")
  .argument("<block_id>", "块 ID")
  .description("删除指定块。会记录写前/写后快照")
  .action((input: string, blockId: string) =>
    runWrite("doc.delete-block", input, { blockId }, async (service, token) =>
      service.deleteBlock(token, blockId),
    ),
  );

doc
  .command("create-table")
  .argument("<doc>", "docx 链接或 document_id")
  .requiredOption("--json-values <json>", "二维数组，例如 [[\"A\",\"B\"],[\"1\",\"2\"]]")
  .option("--parent <block_id>", "父块 ID，默认文档根块")
  .option("--index <number>", "插入位置，默认末尾", parseInt)
  .description("用二维数组创建表格")
  .action((input: string, options: { jsonValues: string; parent?: string; index?: number }) =>
    runWrite("doc.create-table", input, { options }, async (service, token) =>
      service.createTable(token, JSON.parse(options.jsonValues), {
        parentBlockId: options.parent,
        index: options.index,
      }),
    ),
  );

doc
  .command("write-table-cells")
  .argument("<doc>", "docx 链接或 document_id")
  .argument("<table_block_id>", "表格块 ID")
  .requiredOption("--json-values <json>", "二维数组，例如 [[\"A\",\"B\"],[\"1\",\"2\"]]")
  .description("按行列写入表格单元格内容")
  .action((input: string, tableBlockId: string, options: { jsonValues: string }) =>
    runWrite("doc.write-table-cells", input, { tableBlockId, options }, async (service, token) =>
      service.writeTableCells(token, tableBlockId, JSON.parse(options.jsonValues)),
    ),
  );

doc
  .command("insert-table-row")
  .argument("<doc>", "docx 链接或 document_id")
  .argument("<table_block_id>", "表格块 ID")
  .option("--row-index <number>", "插入行位置，默认末尾", parseInt)
  .action((input: string, tableBlockId: string, options: { rowIndex?: number }) =>
    runWrite("doc.insert-table-row", input, { tableBlockId, options }, async (service, token) =>
      service.insertTableRow(token, tableBlockId, options.rowIndex),
    ),
  );

doc
  .command("insert-table-column")
  .argument("<doc>", "docx 链接或 document_id")
  .argument("<table_block_id>", "表格块 ID")
  .option("--column-index <number>", "插入列位置，默认末尾", parseInt)
  .action((input: string, tableBlockId: string, options: { columnIndex?: number }) =>
    runWrite("doc.insert-table-column", input, { tableBlockId, options }, async (service, token) =>
      service.insertTableColumn(token, tableBlockId, options.columnIndex),
    ),
  );

doc
  .command("delete-table-rows")
  .argument("<doc>", "docx 链接或 document_id")
  .argument("<table_block_id>", "表格块 ID")
  .requiredOption("--start <number>", "开始行下标", parseInt)
  .option("--count <number>", "删除行数，默认 1", parseInt)
  .action((input: string, tableBlockId: string, options: { start: number; count?: number }) =>
    runWrite("doc.delete-table-rows", input, { tableBlockId, options }, async (service, token) =>
      service.deleteTableRows(token, tableBlockId, options.start, options.count),
    ),
  );

doc
  .command("delete-table-columns")
  .argument("<doc>", "docx 链接或 document_id")
  .argument("<table_block_id>", "表格块 ID")
  .requiredOption("--start <number>", "开始列下标", parseInt)
  .option("--count <number>", "删除列数，默认 1", parseInt)
  .action((input: string, tableBlockId: string, options: { start: number; count?: number }) =>
    runWrite("doc.delete-table-columns", input, { tableBlockId, options }, async (service, token) =>
      service.deleteTableColumns(token, tableBlockId, options.start, options.count),
    ),
  );

doc
  .command("merge-table-cells")
  .argument("<doc>", "docx 链接或 document_id")
  .argument("<table_block_id>", "表格块 ID")
  .requiredOption("--row-start <number>", "开始行", parseInt)
  .requiredOption("--row-end <number>", "结束行", parseInt)
  .requiredOption("--column-start <number>", "开始列", parseInt)
  .requiredOption("--column-end <number>", "结束列", parseInt)
  .action(
    (
      input: string,
      tableBlockId: string,
      options: { rowStart: number; rowEnd: number; columnStart: number; columnEnd: number },
    ) =>
      runWrite("doc.merge-table-cells", input, { tableBlockId, options }, async (service, token) =>
        service.mergeTableCells(
          token,
          tableBlockId,
          options.rowStart,
          options.rowEnd,
          options.columnStart,
          options.columnEnd,
        ),
      ),
  );

const wiki = program.command("wiki").description("飞书知识库操作");
wiki.command("spaces").action(() => run(async () => printResult(await services().wiki.spaces(), outputOptions())));
wiki
  .command("nodes")
  .argument("<space_id>", "知识库 space_id")
  .option("--parent <node_token>", "父节点 token")
  .action((spaceId: string, options: { parent?: string }) =>
    run(async () => printResult(await services().wiki.nodes(spaceId, options.parent), outputOptions())),
  );
wiki
  .command("get")
  .argument("<token>", "wiki token 或 node token")
  .action((token: string) => run(async () => printResult(await services().wiki.get(token), outputOptions())));
wiki
  .command("create")
  .argument("<space_id>", "知识库 space_id")
  .requiredOption("--title <title>", "标题")
  .option("--parent <node_token>", "父节点 token")
  .action((spaceId: string, options: { title: string; parent?: string }) =>
    run(async () =>
      printResult(await services().wiki.create(spaceId, options.title, options.parent), outputOptions()),
    ),
  );

const drive = program.command("drive").description("飞书云空间操作");
drive
  .command("list")
  .option("--folder <folder_token>", "文件夹 token")
  .action((options: { folder?: string }) =>
    run(async () => printResult(await services().drive.list(options.folder), outputOptions())),
  );
drive
  .command("mkdir")
  .argument("<name>", "文件夹名")
  .option("--folder <folder_token>", "父文件夹 token，默认根目录")
  .action((name: string, options: { folder?: string }) =>
    run(async () => printResult(await services().drive.createFolder(name, options.folder), outputOptions())),
  );
drive
  .command("upload")
  .argument("<file>", "本地文件")
  .requiredOption("--folder <folder_token>", "目标文件夹 token")
  .option("--name <file_name>", "上传后的文件名")
  .action((file: string, options: { folder: string; name?: string }) =>
    run(async () => printResult(await services().drive.upload(file, options.folder, options.name), outputOptions())),
  );
drive
  .command("move")
  .argument("<file_token>", "文件 token")
  .requiredOption("--type <type>", "docx/file/folder/sheet/bitable 等")
  .requiredOption("--folder <folder_token>", "目标文件夹 token")
  .action((fileToken: string, options: { type: never; folder: string }) =>
    run(async () => printResult(await services().drive.move(fileToken, options.type, options.folder), outputOptions())),
  );
drive
  .command("delete")
  .argument("<file_token>", "文件 token")
  .requiredOption("--type <type>", "docx/file/folder/sheet/bitable 等")
  .action((fileToken: string, options: { type: never }) =>
    run(async () => printResult(await services().drive.delete(fileToken, options.type), outputOptions())),
  );

const perm = program.command("perm").description("飞书权限成员操作");
perm
  .command("list")
  .argument("<token>", "资源 token")
  .requiredOption("--type <type>", "docx/wiki/file/folder 等")
  .action((token: string, options: { type: never }) =>
    run(async () => printResult(await services().perm.list(token, options.type), outputOptions())),
  );
perm
  .command("add")
  .argument("<token>", "资源 token")
  .requiredOption("--type <type>", "docx/wiki/file/folder 等")
  .requiredOption("--member-type <member_type>", "email/openid/userid/groupid 等")
  .requiredOption("--member-id <member_id>", "成员 ID")
  .requiredOption("--perm <perm>", "view/edit/full_access")
  .action((token: string, options: { type: never; memberType: never; memberId: string; perm: never }) =>
    run(async () =>
      printResult(
        await services().perm.add(token, options.type, options.memberType, options.memberId, options.perm),
        outputOptions(),
      ),
    ),
  );
perm
  .command("remove")
  .argument("<token>", "资源 token")
  .requiredOption("--type <type>", "docx/wiki/file/folder 等")
  .requiredOption("--member-type <member_type>", "email/openid/userid/groupid 等")
  .requiredOption("--member-id <member_id>", "成员 ID")
  .action((token: string, options: { type: never; memberType: never; memberId: string }) =>
    run(async () =>
      printResult(
        await services().perm.remove(token, options.type, options.memberType, options.memberId),
        outputOptions(),
      ),
    ),
  );

program.parseAsync(process.argv).catch(fail);

function services() {
  const config = loadConfig({ configPath: globalOptions().config });
  const client = createFeishuClient(config);
  return {
    config,
    doc: new FeishuDocService(client),
    wiki: new FeishuWikiService(client),
    drive: new FeishuDriveService(client),
    perm: new FeishuPermService(client),
    recorder: new RunRecorder({
      rootDir: config.runsDir,
      enabled: config.recordWrites && globalOptions().noRecord !== true,
    }),
  };
}

function globalOptions(): GlobalOptions {
  return program.opts<GlobalOptions>();
}

function outputOptions() {
  return { json: globalOptions().json };
}

async function run(fn: () => Promise<void>) {
  try {
    await fn();
  } catch (error) {
    fail(error);
  }
}

async function runWrite(
  action: string,
  input: string,
  request: unknown,
  fn: (service: FeishuDocService, token: string) => Promise<unknown>,
) {
  return run(async () => {
    const svc = services();
    const token = parseFeishuToken(input, "docx").token;
    const before = (await svc.doc.listBlocks(token)).blocks;
    const result = await fn(svc.doc, token);
    const after = (await svc.doc.listBlocks(token)).blocks;
    const record_file = await svc.recorder.record({
      action,
      target: token,
      request,
      before,
      after,
      result,
    });
    printResult({ ...asObject(result), record_file }, outputOptions());
  });
}

function readInput(options: { file?: string; text?: string }) {
  if (options.text !== undefined) return options.text;
  if (options.file !== undefined) return readFileSync(options.file, "utf8");
  return undefined;
}

function requiredInput(options: { file?: string; text?: string }) {
  const input = readInput(options);
  if (input === undefined) throw new Error("请提供 --text 或 --file");
  return input;
}

function asObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) return value as Record<string, unknown>;
  return { result: value };
}

function mask(value: string) {
  if (value.length <= 8) return "****";
  return `${value.slice(0, 4)}****${value.slice(-4)}`;
}
