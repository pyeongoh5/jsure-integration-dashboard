import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import {
  byCategory,
  findPolicies,
  parsePolicy,
  renderCategoryMenu,
  renderIndex,
  type Policy,
} from "./policy-store";

/**
 * 정책 문서를 읽어 메모리에 둔다.
 *
 * 봇은 코드나 스키마에서 업무 규칙을 추론하지 않는다 — 여기 적힌 것만 근거로 쓴다.
 * 작성 규칙은 policies/README.md 참고.
 */
@Injectable()
export class SlackbotPolicyService implements OnModuleInit {
  private readonly logger = new Logger(SlackbotPolicyService.name);
  private policies: Policy[] = [];

  onModuleInit(): void {
    const dir = this.resolveDir();
    if (!dir) {
      this.logger.warn("정책 문서 디렉터리를 찾지 못했다. 정책 없이 동작한다.");
      return;
    }

    this.policies = readdirSync(dir)
      .filter((name) => name.endsWith(".md") && name !== "README.md")
      .map((name) => {
        const slug = name.replace(/\.md$/, "");
        const parsed = parsePolicy(slug, readFileSync(join(dir, name), "utf8"));
        if (!parsed) {
          this.logger.warn(`정책 문서 형식이 올바르지 않다: ${name}`);
        }
        return parsed;
      })
      .filter((policy): policy is Policy => policy !== null);

    this.logger.log(`정책 문서 ${this.policies.length}건 로드 (${dir})`);
  }

  list(): Policy[] {
    return this.policies;
  }

  /** "어떤 정책을 알려드릴까요?" 에 쓸 카테고리 메뉴. */
  categoryMenu(): string {
    return renderCategoryMenu(this.policies);
  }

  /**
   * 조회 결과. 단계에 따라 모양이 다르다.
   * - menu: 카테고리 메뉴 (고르게 해야 함)
   * - list: 카테고리 안의 문서 목록 (좁혀야 함)
   * - body: 문서 본문 (답할 수 있음)
   * - none: 해당 문서 없음 (추측 금지)
   */
  lookup(topic: string): { kind: "list" | "body" | "none"; text: string } {
    const trimmed = topic.trim();

    // 1) slug 가 정확히 맞으면 바로 본문
    const exact = this.policies.find((policy) => policy.slug === trimmed);
    if (exact) return { kind: "body", text: this.renderBodies([exact]) };

    // 2) 카테고리로 맞으면 그 안의 목록 — 한 건뿐이면 바로 본문으로 건너뛴다
    const inCategory = byCategory(this.policies, trimmed);
    if (inCategory.length === 1 && inCategory[0]) {
      return { kind: "body", text: this.renderBodies(inCategory) };
    }
    if (inCategory.length > 1) {
      return { kind: "list", text: renderIndex(inCategory) };
    }

    // 3) 질문 문장으로 검색
    const found = findPolicies(this.policies, trimmed);
    if (found.length > 0) {
      return { kind: "body", text: this.renderBodies(found.slice(0, 3)) };
    }

    return { kind: "none", text: "" };
  }

  private renderBodies(policies: Policy[]): string {
    return policies
      .map((policy) => `# ${policy.title}\n\n${policy.body}`)
      .join("\n\n---\n\n");
  }

  /**
   * webpack 번들이라 __dirname 이 dist 를 가리킨다. 실행 위치도 상황마다 달라
   * 몇 군데를 순서대로 본다 — 못 찾으면 정책 없이 뜨고 경고만 남긴다.
   */
  private resolveDir(): string | null {
    const candidates = [
      process.env.SLACKBOT_POLICY_DIR,
      resolve(process.cwd(), "policies"),
      resolve(process.cwd(), "apps/api/policies"),
      resolve(__dirname, "../../policies"),
    ].filter((path): path is string => Boolean(path));

    return candidates.find((path) => existsSync(path)) ?? null;
  }
}
