# feishu-doc-cli

独立飞书/Lark 文档 CLI，给 Hermes、Codex、OpenClaw 或其他 Agent 调用。运行时不启动 OpenClaw，也不依赖 OpenClaw 配置。

## 安装

```bash
git clone https://github.com/guasnq/feishu-doc-cli.git
cd feishu-doc-cli
npm install
npm run build
npm link
```

## 配置

优先读取环境变量：

```bash
export FEISHU_APP_ID=cli_xxx
export FEISHU_APP_SECRET=xxx
export FEISHU_DOMAIN=https://open.feishu.cn
```

也可以写入：

```bash
~/.feishu-doc-cli/config.yaml
```

字段示例见 `config.example.yaml`。`FEISHU_DOMAIN` 兼容 `feishu`、`lark`、完整 URL 三种写法。

## 常用命令

```bash
feishu-doc config check
feishu-doc doc read "https://xxx.feishu.cn/docx/xxxxx"
feishu-doc doc stats "https://xxx.feishu.cn/docx/xxxxx"
feishu-doc doc blocks "https://xxx.feishu.cn/docx/xxxxx"
feishu-doc doc append "https://xxx.feishu.cn/docx/xxxxx" --file ./draft.md
feishu-doc doc insert "https://xxx.feishu.cn/docx/xxxxx" --parent block_id --index 2 --text "## 新段落"
feishu-doc doc write "https://xxx.feishu.cn/docx/xxxxx" --file ./full.md
feishu-doc doc update-block "https://xxx.feishu.cn/docx/xxxxx" block_id --text "替换文本"
feishu-doc doc delete-block "https://xxx.feishu.cn/docx/xxxxx" block_id
feishu-doc doc create-table "https://xxx.feishu.cn/docx/xxxxx" --json-values '[["列 A","列 B"],["1","2"]]'
feishu-doc doc write-table-cells "https://xxx.feishu.cn/docx/xxxxx" table_block_id --json-values '[["新 A","新 B"]]'
feishu-doc doc insert-table-row "https://xxx.feishu.cn/docx/xxxxx" table_block_id --row-index 1
feishu-doc doc delete-table-columns "https://xxx.feishu.cn/docx/xxxxx" table_block_id --start 2 --count 1
feishu-doc doc merge-table-cells "https://xxx.feishu.cn/docx/xxxxx" table_block_id --row-start 0 --row-end 1 --column-start 0 --column-end 2
```

Wiki、云空间、权限：

```bash
feishu-doc wiki spaces
feishu-doc wiki nodes <space_id>
feishu-doc wiki get <wiki_or_node_token>
feishu-doc drive list --folder <folder_token>
feishu-doc drive upload ./file.pdf --folder <folder_token>
feishu-doc perm list <doc_token> --type docx
feishu-doc perm add <doc_token> --type docx --member-type email --member-id someone@example.com --perm edit
```

## 给 Agent 调用

建议让 Hermes 只调用这个 CLI，不要把完整飞书 MCP 挂进上下文。命令输出默认是 JSON，适合 Agent 解析。

写操作默认会把写前块、写后块、请求参数和结果记录到：

```bash
~/.feishu-doc-cli/runs
```

这不是为了阉割功能，而是为了排查长文档或复杂块被飞书转换 API 破坏时的问题。复杂增删改查可以继续做，只是每次都有可追溯记录。

## 当前边界

`doc write` 会清空正文后重写，适合整篇文档生成；如果是已有复杂文档，优先使用 `append`、`insert`、`update-block`、`delete-block` 和表格局部命令。飞书开放平台本身对部分复杂块有约束，所以所有写操作都会保留快照，便于回溯。

## 许可证

MIT
