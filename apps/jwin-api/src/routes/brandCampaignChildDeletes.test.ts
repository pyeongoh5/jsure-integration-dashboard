import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BRAND_CAMPAIGN_CHILD_MODELS } from './admin';

/** vitest 는 패키지 루트(apps/jwin-api)에서 돌아 cwd 가 고정이다. */
const SCHEMA_PATH = join(
  process.cwd(),
  '../../packages/jwin-db/prisma/schema.prisma',
);

/**
 * 스키마에서 `BrandCampaign @relation` 을 가진 모델명을 뽑는다.
 *
 * BrandCampaign 삭제는 이 모델들의 행을 먼저 지워야 한다 — FK 가 전부 RESTRICT 라
 * 하나라도 남으면 삭제가 거절된다. 실제로 BrandMetricSnapshot 이 추가됐을 때
 * 삭제 목록에 반영되지 않아 시즌·참여 삭제가 둘 다 500 으로 막혔다.
 */
function childModelsFromSchema(): string[] {
  const schema = readFileSync(SCHEMA_PATH, 'utf8');
  const models: string[] = [];
  let current: string | null = null;
  for (const line of schema.split('\n')) {
    const modelStart = /^model\s+(\w+)\s*\{/.exec(line);
    if (modelStart) {
      current = modelStart[1] ?? null;
      continue;
    }
    if (line.startsWith('}')) {
      current = null;
      continue;
    }
    if (current && /\bBrandCampaign\s+@relation\b/.test(line)) {
      models.push(current);
    }
  }
  return models;
}

/** Prisma 클라이언트의 모델 접근자는 첫 글자만 소문자다. */
function toClientKey(modelName: string): string {
  return modelName.charAt(0).toLowerCase() + modelName.slice(1);
}

describe('brandCampaignChildDeletes', () => {
  it('BrandCampaign 을 참조하는 모든 모델이 삭제 목록에 있다', () => {
    const fromSchema = childModelsFromSchema().map(toClientKey).sort();
    expect(fromSchema.length).toBeGreaterThan(0);
    expect([...BRAND_CAMPAIGN_CHILD_MODELS].sort()).toEqual(fromSchema);
  });
});
