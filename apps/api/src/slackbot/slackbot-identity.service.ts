import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";

export type AskerIdentity = { adminId: string; name: string } | null;

/**
 * 슬랙 계정을 어드민 계정에 잇는다.
 *
 * 이메일로 맞춘다. 어드민 계정이 전부 회사 도메인이라 슬랙 이메일과 같고, 그래서
 * 매핑 테이블도 연동 화면도 필요 없다 — 사람이 손으로 이어줄 것이 없으면 틀어질
 * 일도 없다. 이메일이 다른 사람이 생기면 그때 AdminUser 에 slackUserId 를 더한다.
 *
 * 슬랙 이메일은 워크스페이스가 확인한 값이라 신원의 근거로 쓸 만하다.
 */
@Injectable()
export class SlackbotIdentityService {
  private readonly logger = new Logger(SlackbotIdentityService.name);
  /**
   * 멘션마다 슬랙 API 를 부르지 않도록 둔다. 사람의 소속은 자주 바뀌지 않는다.
   *
   * 성공한 것만 담는다. 실패까지 담았더니 스코프를 넓히고 재설치해도 프로세스가
   * 살아 있는 동안 계속 "연결 안 됨" 이 나왔다 — 고쳐도 고쳐지지 않는 모양이 된다.
   * 실패는 어차피 드물고, 다시 물어보는 비용이 그 혼란보다 싸다.
   */
  private readonly cache = new Map<string, NonNullable<AskerIdentity>>();

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  async resolve(slackUserId?: string): Promise<AskerIdentity> {
    if (!slackUserId) return null;
    const cached = this.cache.get(slackUserId);
    if (cached) return cached;

    const identity = await this.lookup(slackUserId);
    if (identity) this.cache.set(slackUserId, identity);
    return identity;
  }

  /** 담당자 이름으로 어드민을 찾는다. 부분 일치 — 사람은 성이나 이름만 말한다. */
  async findByName(name: string): Promise<{ id: string; name: string }[]> {
    const admins = await this.prisma.adminUser.findMany({
      where: {
        status: "ACTIVE",
        name: { contains: name, mode: "insensitive" },
      },
      select: { id: true, name: true },
      take: 5,
    });
    return admins.map((admin) => ({ id: admin.id, name: admin.name ?? "" }));
  }

  private async lookup(slackUserId: string): Promise<AskerIdentity> {
    const email = await this.fetchEmail(slackUserId);
    if (!email) return null;

    const admin = await this.prisma.adminUser.findFirst({
      // 정지된 계정은 잇지 않는다 — 떠난 사람이 "내 담당" 을 물을 수 있으면 안 된다.
      where: { email: { equals: email, mode: "insensitive" }, status: "ACTIVE" },
      select: { id: true, name: true, email: true },
    });
    if (!admin) {
      this.logger.log(`어드민 계정을 찾지 못했다: ${email}`);
      return null;
    }
    return { adminId: admin.id, name: admin.name ?? admin.email };
  }

  private async fetchEmail(slackUserId: string): Promise<string | null> {
    const token = this.config.get<string>("SLACK_BOT_TOKEN");
    if (!token) return null;

    try {
      const response = await fetch(
        `https://slack.com/api/users.info?user=${encodeURIComponent(slackUserId)}`,
        { headers: { Authorization: `Bearer ${token}` } },
      );
      const body = (await response.json()) as {
        ok?: boolean;
        error?: string;
        user?: { profile?: { email?: string } };
      };
      if (!body.ok) {
        // users:read.email 스코프가 없으면 missing_scope 가 온다. 재설치가 필요하다.
        this.logger.warn(`슬랙 사용자 조회 실패: ${body.error ?? "unknown"}`);
        return null;
      }
      return body.user?.profile?.email ?? null;
    } catch (error) {
      this.logger.warn(`슬랙 사용자 조회 실패: ${String(error)}`);
      return null;
    }
  }
}

/**
 * 묻는 사람이 누구인지를 질문 앞에 붙인다.
 *
 * 지침(시스템 프롬프트)이 아니라 질문 쪽에 넣는다 — 지침은 캐시되어 있어서 사람마다
 * 달라지면 매번 캐시가 깨진다.
 */
export function askerPreamble(identity: AskerIdentity): string {
  if (!identity) {
    return [
      "[묻는 사람: 어드민 계정과 연결되지 않음]",
      "'내가 담당하는' 류의 질문에는 답할 수 없다. 슬랙 이메일과 같은 어드민 계정이 없다고 알릴 것.",
      "",
    ].join("\n");
  }
  return [
    `[묻는 사람: ${identity.name} / 어드민 id: ${identity.adminId}]`,
    "'내가', '제가', '私の' 가 들어간 질문은 이 id 로 거른다.",
    "담당 캠페인은 campaigns.manager_ids 에 이 id 가 들어 있는 것이다.",
    "id 를 답에 쓰지 않는다 — 사람 이름으로 말한다.",
    "",
  ].join("\n");
}
