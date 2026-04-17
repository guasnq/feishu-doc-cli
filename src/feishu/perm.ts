import type { FeishuClient } from "./client.js";
import { assertOk } from "./client.js";

type ListTokenType =
  | "doc"
  | "sheet"
  | "file"
  | "wiki"
  | "bitable"
  | "docx"
  | "mindnote"
  | "minutes"
  | "slides";
type CreateTokenType = ListTokenType | "folder";
type MemberType =
  | "email"
  | "openid"
  | "unionid"
  | "openchat"
  | "opendepartmentid"
  | "userid"
  | "groupid"
  | "wikispaceid";
type PermType = "view" | "edit" | "full_access";

export class FeishuPermService {
  constructor(private readonly client: FeishuClient) {}

  async list(token: string, type: ListTokenType) {
    const res = assertOk(
      await this.client.drive.permissionMember.list({
        path: { token },
        params: { type },
      }),
    );
    return {
      members:
        res.data?.items?.map((member) => ({
          member_type: member.member_type,
          member_id: member.member_id,
          perm: member.perm,
          name: member.name,
        })) ?? [],
    };
  }

  async add(token: string, type: CreateTokenType, memberType: MemberType, memberId: string, perm: PermType) {
    const res = assertOk(
      await this.client.drive.permissionMember.create({
        path: { token },
        params: { type, need_notification: false },
        data: {
          member_type: memberType,
          member_id: memberId,
          perm,
        },
      }),
    );
    return { success: true, member: res.data?.member };
  }

  async remove(token: string, type: CreateTokenType, memberType: MemberType, memberId: string) {
    assertOk(
      await this.client.drive.permissionMember.delete({
        path: { token, member_id: memberId },
        params: { type, member_type: memberType },
      }),
    );
    return { success: true };
  }
}
