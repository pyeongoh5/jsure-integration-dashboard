export type Policy = {
  /** 파일명에서 .md 를 뺀 값. 툴 인자로 쓰는 식별자. */
  slug: string;
  title: string;
  /**
   * 소속 영역. "어떤 정책을 알려드릴까요?" 메뉴의 항목이 된다.
   * 기한처럼 두 영역에 걸치는 문서가 있어 복수 지정을 허용한다.
   */
  categories: string[];
  keywords: string[];
  /** 첫 문단 — 목록에 쓰는 한 줄 요약. */
  summary: string;
  body: string;
};

/**
 * 정책 문서 한 개를 파싱한다.
 *
 * gray-matter 같은 라이브러리를 쓰지 않는다 — 형식이 title·keywords 둘뿐이라
 * 의존성 하나를 늘릴 값어치가 없다.
 */
export function parsePolicy(slug: string, raw: string): Policy | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(raw.trim());
  if (!match) return null;

  const frontMatter = match[1] ?? "";
  const body = match[2] ?? "";
  const meta = new Map<string, string>();
  for (const line of frontMatter.split(/\r?\n/)) {
    const at = line.indexOf(":");
    if (at === -1) continue;
    meta.set(line.slice(0, at).trim(), line.slice(at + 1).trim());
  }

  const title = meta.get("title");
  if (!title) return null;

  const splitList = (value: string | undefined): string[] =>
    (value ?? "")
      .split(",")
      .map((word) => word.trim())
      .filter(Boolean);

  const categories = splitList(meta.get("category"));
  if (categories.length === 0) return null;

  const keywords = splitList(meta.get("keywords")).map((word) =>
    word.toLowerCase(),
  );

  const trimmed = body.trim();
  const summary = trimmed.split(/\r?\n\s*\r?\n/)[0]?.trim() ?? "";

  return { slug, title, categories, keywords, summary, body: trimmed };
}

/** 메뉴에 쓸 카테고리 목록. 문서 수가 많은 순. */
export function listCategories(
  policies: Policy[],
): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const policy of policies) {
    for (const category of policy.categories) {
      counts.set(category, (counts.get(category) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
}

/** 카테고리 이름이 정확히(또는 부분 문자열로) 맞는 문서들. */
export function byCategory(policies: Policy[], category: string): Policy[] {
  const needle = category.trim().toLowerCase();
  if (!needle) return [];
  return policies.filter((policy) =>
    policy.categories.some((name) => {
      const value = name.toLowerCase();
      return value === needle || needle.includes(value);
    }),
  );
}

/**
 * 질문에서 관련 정책을 찾는다.
 *
 * 형태소 분석 없이 부분 문자열 포함으로만 본다 — 한국어라 조사가 붙어도
 * ("마감일은" ⊃ "마감") 걸리기 때문에 이 정도로 충분하다.
 * 정확도가 부족해지면 그때 올리면 된다.
 */
export function findPolicies(policies: Policy[], question: string): Policy[] {
  const haystack = question.toLowerCase();

  const scored = policies
    .map((policy) => {
      let score = policy.keywords.filter((word) =>
        haystack.includes(word),
      ).length;
      if (haystack.includes(policy.title.toLowerCase())) score += 2;
      return { policy, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map((entry) => entry.policy);
}

/**
 * 서버 instructions 에 실을 카테고리 메뉴.
 *
 * 문서 전체 목록을 싣지 않는다 — 문서가 늘어날수록 instructions 가 비대해지고,
 * 사용자에게도 한 번에 다 들이밀 수 없기 때문이다. 메뉴만 보여주고 고르게 한다.
 */
export function renderCategoryMenu(policies: Policy[]): string {
  const categories = listCategories(policies);
  if (categories.length === 0) return "(등록된 정책 문서가 없다.)";
  return categories
    .map((entry) => `- ${entry.name} (${entry.count}건)`)
    .join("\n");
}

/** 카테고리 안의 문서 목록. 제목·요약만 */
export function renderIndex(policies: Policy[]): string {
  if (policies.length === 0) return "(해당하는 정책 문서가 없다.)";
  return policies
    .map((policy) => `- ${policy.slug}: ${policy.title} — ${policy.summary}`)
    .join("\n");
}
