import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadConfig } from "../src/config.js";

describe("loadConfig", () => {
  it("loads credentials from env first", () => {
    const config = loadConfig({
      env: {
        FEISHU_APP_ID: "env_app",
        FEISHU_APP_SECRET: "env_secret",
        FEISHU_DOMAIN: "https://open.feishu.cn",
      },
      configPath: "/missing/config.yaml",
    });

    expect(config.credentials.appId).toBe("env_app");
    expect(config.credentials.appSecret).toBe("env_secret");
    expect(config.domain).toBe("https://open.feishu.cn");
  });

  it("loads credentials from yaml when env is absent", () => {
    const dir = mkdtempSync(join(tmpdir(), "feishu-doc-cli-"));
    const configPath = join(dir, "config.yaml");
    writeFileSync(
      configPath,
      "app_id: file_app\napp_secret: file_secret\ndomain: https://open.larksuite.com\n",
    );

    const config = loadConfig({ env: {}, configPath });
    expect(config.credentials.appId).toBe("file_app");
    expect(config.credentials.appSecret).toBe("file_secret");
    expect(config.domain).toBe("https://open.larksuite.com");
  });
});
