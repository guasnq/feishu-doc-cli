import type { FeishuClient } from "./client.js";
import { assertOk } from "./client.js";

export class FeishuWikiService {
  constructor(private readonly client: FeishuClient) {}

  async spaces() {
    const res = assertOk(await this.client.wiki.space.list({}));
    return {
      spaces:
        res.data?.items?.map((space) => ({
          space_id: space.space_id,
          name: space.name,
          description: space.description,
          visibility: space.visibility,
        })) ?? [],
    };
  }

  async nodes(spaceId: string, parentNodeToken?: string) {
    const res = assertOk(
      await this.client.wiki.spaceNode.list({
        path: { space_id: spaceId },
        params: { parent_node_token: parentNodeToken },
      }),
    );
    return {
      nodes:
        res.data?.items?.map((node) => ({
          node_token: node.node_token,
          obj_token: node.obj_token,
          obj_type: node.obj_type,
          title: node.title,
          has_child: node.has_child,
        })) ?? [],
    };
  }

  async get(token: string) {
    const res = assertOk(
      await this.client.wiki.space.getNode({
        params: { token },
      }),
    );
    return { node: res.data?.node };
  }

  async create(spaceId: string, title: string, parentNodeToken?: string) {
    const res = assertOk(
      await this.client.wiki.spaceNode.create({
        path: { space_id: spaceId },
        data: {
          obj_type: "docx",
          node_type: "origin",
          title,
          parent_node_token: parentNodeToken,
        },
      }),
    );
    return { node: res.data?.node };
  }
}
