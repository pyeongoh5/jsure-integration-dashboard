import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import {
  byCategory,
  findPolicies,
  listCategories,
  parsePolicy,
  renderCategoryMenu,
  renderIndex,
  type Policy,
} from "./policy-store";

const POLICY_DIR = join(__dirname, "../../policies");

const sample = `---
title: 기한 계산
category: 캠페인, 응모
keywords: 기한, 마감, 투고
---

캠페인·응모에서 쓰는 기한의 기준점과 계산식.

## 규칙

수령 확인일 + 14일.
`;

const settlement = `---
title: 정산
category: 정산
keywords: 정산, 지급, 보수
---

정산 규칙.
`;

const applicationStatus = `---
title: 응모 상태
category: 응모
keywords: 응모, 상태, 승인
---

응모 상태값의 뜻.
`;

describe("정책 문서 파싱", () => {
  it("제목·카테고리·키워드·요약·본문을 나눈다", () => {
    const policy = parsePolicy("deadlines", sample);
    expect(policy?.title).toBe("기한 계산");
    expect(policy?.categories).toEqual(["캠페인", "응모"]);
    expect(policy?.keywords).toEqual(["기한", "마감", "투고"]);
    expect(policy?.summary).toBe("캠페인·응모에서 쓰는 기한의 기준점과 계산식.");
    expect(policy?.body).toContain("수령 확인일 + 14일");
  });

  it("front matter 가 없으면 버린다", () => {
    expect(parsePolicy("x", "# 제목만 있는 문서")).toBeNull();
  });

  it("title 이 없으면 버린다", () => {
    expect(parsePolicy("x", "---\ncategory: 응모\n---\n본문")).toBeNull();
  });

  it("category 가 없으면 버린다", () => {
    // 카테고리가 없으면 메뉴에 못 올라가 사용자가 영영 못 찾는다.
    expect(parsePolicy("x", "---\ntitle: 제목\n---\n본문")).toBeNull();
  });
});

describe("카테고리", () => {
  const policies = [
    parsePolicy("deadlines", sample),
    parsePolicy("settlement", settlement),
    parsePolicy("application-status", applicationStatus),
  ].filter((policy): policy is Policy => policy !== null);

  it("문서 수와 함께 집계한다", () => {
    const categories = listCategories(policies);
    expect(categories).toContainEqual({ name: "응모", count: 2 });
    expect(categories).toContainEqual({ name: "캠페인", count: 1 });
  });

  it("문서가 많은 카테고리를 앞에 둔다", () => {
    expect(listCategories(policies)[0]?.name).toBe("응모");
  });

  it("카테고리로 문서를 추린다", () => {
    expect(byCategory(policies, "응모").map((p) => p.slug).sort()).toEqual([
      "application-status",
      "deadlines",
    ]);
  });

  it("'응모 정책 알려줘' 처럼 말해도 카테고리를 찾는다", () => {
    expect(byCategory(policies, "응모 정책 알려줘")).toHaveLength(2);
  });

  it("없는 카테고리는 빈 배열", () => {
    expect(byCategory(policies, "배송비")).toEqual([]);
  });

  it("메뉴에 건수를 붙여 보여준다", () => {
    const menu = renderCategoryMenu(policies);
    expect(menu).toContain("- 응모 (2건)");
    expect(menu).toContain("- 정산 (1건)");
    // 본문은 메뉴에 싣지 않는다 — 한 번에 다 보여주지 않는 게 요점이다.
    expect(menu).not.toContain("수령 확인일");
  });

  it("문서가 없으면 메뉴도 비었다고 알린다", () => {
    expect(renderCategoryMenu([])).toContain("없다");
  });
});

describe("정책 검색", () => {
  const policies = [
    parsePolicy("deadlines", sample),
    parsePolicy("settlement", settlement),
  ].filter((policy): policy is Policy => policy !== null);

  it("조사가 붙어도 키워드를 찾는다", () => {
    // 형태소 분석 없이 부분 문자열로만 본다 — "마감일은" ⊃ "마감"
    expect(findPolicies(policies, "투고 마감일은 언제야?")[0]?.slug).toBe(
      "deadlines",
    );
  });

  it("관련 없는 질문에는 아무것도 주지 않는다", () => {
    // 빈 결과여야 봇이 '알 수 없음'으로 답한다. 억지로 매칭하면 엉뚱한 근거가 된다.
    expect(findPolicies(policies, "오늘 점심 뭐 먹지")).toEqual([]);
  });

  it("더 많이 맞는 문서를 앞에 둔다", () => {
    expect(findPolicies(policies, "정산 지급 보수 기준")[0]?.slug).toBe(
      "settlement",
    );
  });
});

describe("실제 정책 문서", () => {
  const files = readdirSync(POLICY_DIR).filter(
    (name) => name.endsWith(".md") && name !== "README.md",
  );
  const policies = files
    .map((name) =>
      parsePolicy(
        name.replace(/\.md$/, ""),
        readFileSync(join(POLICY_DIR, name), "utf8"),
      ),
    )
    .filter((policy): policy is Policy => policy !== null);

  it("문서가 한 건 이상 있다", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it.each(files)("%s 가 형식을 지킨다", (name) => {
    const policy = parsePolicy(
      name.replace(/\.md$/, ""),
      readFileSync(join(POLICY_DIR, name), "utf8"),
    );
    expect(policy).not.toBeNull();
    expect(policy?.categories.length).toBeGreaterThan(0);
    // 키워드가 비면 질문에 걸리지 않아 문서가 있어도 '알 수 없음'이 된다.
    expect(policy?.keywords.length).toBeGreaterThan(0);
    expect(policy?.summary.length).toBeGreaterThan(0);
  });

  it("카테고리가 지나치게 많지 않다", () => {
    // 메뉴가 길어지면 사용자가 어디를 골라야 할지 헷갈린다. README 의 기준과 같다.
    expect(listCategories(policies).length).toBeLessThanOrEqual(6);
  });

  it("카테고리 안의 목록에 모든 문서가 나온다", () => {
    const index = renderIndex(policies);
    for (const policy of policies) expect(index).toContain(policy.title);
  });
});
