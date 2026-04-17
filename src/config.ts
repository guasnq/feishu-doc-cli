import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import YAML from "yaml";
import { z } from "zod";

export const DEFAULT_CONFIG_PATH = join(homedir(), ".feishu-doc-cli", "config.yaml");
export const DEFAULT_RUNS_DIR = join(homedir(), ".feishu-doc-cli", "runs");

export type FeishuConfig = {
  credentials: {
    appId: string;
    appSecret: string;
  };
  domain: string;
  runsDir: string;
  recordWrites: boolean;
};

const fileConfigSchema = z
  .object({
    app_id: z.string().optional(),
    app_secret: z.string().optional(),
    domain: z.string().optional(),
    runs_dir: z.string().optional(),
    record_writes: z.boolean().optional(),
  })
  .passthrough();

type LoadConfigOptions = {
  env?: NodeJS.ProcessEnv | Record<string, string | undefined>;
  configPath?: string;
};

export function ensureConfigDir(configPath = DEFAULT_CONFIG_PATH) {
  mkdirSync(dirname(configPath), { recursive: true });
}

export function loadConfig(options: LoadConfigOptions = {}): FeishuConfig {
  const env = options.env ?? process.env;
  const configPath = options.configPath ?? env.FEISHU_DOC_CLI_CONFIG ?? DEFAULT_CONFIG_PATH;
  const fileConfig = loadFileConfig(configPath);

  const appId = env.FEISHU_APP_ID ?? fileConfig.app_id;
  const appSecret = env.FEISHU_APP_SECRET ?? fileConfig.app_secret;

  if (!appId || !appSecret) {
    throw new Error(
      `缺少飞书应用凭证。请设置 FEISHU_APP_ID / FEISHU_APP_SECRET，或写入 ${configPath}`,
    );
  }

  return {
    credentials: {
      appId,
      appSecret,
    },
    domain: normalizeDomain(env.FEISHU_DOMAIN ?? fileConfig.domain),
    runsDir: env.FEISHU_DOC_RUNS_DIR ?? fileConfig.runs_dir ?? DEFAULT_RUNS_DIR,
    recordWrites: parseBoolean(env.FEISHU_DOC_RECORD_WRITES, fileConfig.record_writes ?? true),
  };
}

function loadFileConfig(configPath: string) {
  if (!existsSync(configPath)) return {};
  const parsed = YAML.parse(readFileSync(configPath, "utf8")) ?? {};
  return fileConfigSchema.parse(parsed);
}

function parseBoolean(value: string | boolean | undefined, fallback: boolean) {
  if (typeof value === "boolean") return value;
  if (value === undefined) return fallback;
  return !["0", "false", "no", "off"].includes(value.toLowerCase());
}

function normalizeDomain(value?: string) {
  if (!value || value === "feishu") return "https://open.feishu.cn";
  if (value === "lark") return "https://open.larksuite.com";
  return value;
}
