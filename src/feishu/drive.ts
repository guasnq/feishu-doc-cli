import { createReadStream, statSync } from "node:fs";
import { basename } from "node:path";
import type { FeishuClient } from "./client.js";
import { assertOk } from "./client.js";

type DriveType = "doc" | "docx" | "sheet" | "bitable" | "folder" | "file" | "mindnote" | "slides";

export class FeishuDriveService {
  constructor(private readonly client: FeishuClient) {}

  async list(folderToken?: string) {
    const res = assertOk(
      await this.client.drive.file.list({
        params: folderToken ? { folder_token: folderToken } : {},
      }),
    );
    return {
      files:
        res.data?.files?.map((file) => ({
          token: file.token,
          name: file.name,
          type: file.type,
          url: file.url,
          created_time: file.created_time,
          modified_time: file.modified_time,
          owner_id: file.owner_id,
        })) ?? [],
      next_page_token: res.data?.next_page_token,
    };
  }

  async createFolder(name: string, folderToken = "0") {
    const res = assertOk(
      await this.client.drive.file.createFolder({
        data: { name, folder_token: folderToken },
      }),
    );
    return { token: res.data?.token, url: res.data?.url };
  }

  async move(fileToken: string, type: DriveType, folderToken: string) {
    const res = assertOk(
      await this.client.drive.file.move({
        path: { file_token: fileToken },
        data: { type, folder_token: folderToken },
      }),
    );
    return { success: true, task_id: res.data?.task_id };
  }

  async delete(fileToken: string, type: DriveType) {
    const res = assertOk(
      await this.client.drive.file.delete({
        path: { file_token: fileToken },
        params: { type },
      }),
    );
    return { success: true, task_id: res.data?.task_id };
  }

  async upload(filePath: string, folderToken: string, fileName = basename(filePath)) {
    const stat = statSync(filePath);
    const res = await this.client.drive.file.uploadAll({
        data: {
          file_name: fileName,
          parent_type: "explorer",
          parent_node: folderToken,
          size: stat.size,
          file: createReadStream(filePath),
        },
      });
    if (!res?.file_token) throw new Error("上传失败：飞书没有返回 file_token");
    return { file_token: res.file_token };
  }
}
