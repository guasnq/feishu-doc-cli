import * as Lark from "@larksuiteoapi/node-sdk";
import type { FeishuConfig } from "../config.js";

export type FeishuClient = Lark.Client;

export function createFeishuClient(config: FeishuConfig): FeishuClient {
  const useProxy = process.env.FEISHU_DOC_USE_PROXY === "1" || process.env.FEISHU_DOC_USE_PROXY === "true";
  if (!useProxy) {
    disableProxyForCurrentProcess();
  }
  return new Lark.Client({
    appId: config.credentials.appId,
    appSecret: config.credentials.appSecret,
    domain: config.domain,
    loggerLevel: Lark.LoggerLevel.error,
  });
}

function disableProxyForCurrentProcess() {
  // 本机代理端口常见是 SOCKS，但 http_proxy 被设置成 http://127.0.0.1:端口时，
  // axios 会把飞书 HTTPS 请求发坏。默认让飞书 OpenAPI 直连；确实要代理时设置 FEISHU_DOC_USE_PROXY=1。
  for (const key of ["http_proxy", "https_proxy", "all_proxy", "HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"]) {
    delete process.env[key];
  }
}

export function assertOk<T extends { code?: number; msg?: string }>(res: T): T {
  if (res.code !== 0) {
    throw new Error(`${res.msg ?? "飞书接口调用失败"}${res.code ? ` (code: ${res.code})` : ""}`);
  }
  return res;
}
