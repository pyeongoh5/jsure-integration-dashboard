-- 봇이 틀린 답을 했다고 사람이 짚어준 기록. 모아서 정책 문서·지침을 고치는 데 쓴다.
CREATE TABLE "slackbot_corrections" (
  "id"          TEXT NOT NULL,
  "threadKey"   TEXT NOT NULL,
  "slackUserId" TEXT,
  "question"    TEXT NOT NULL,
  "answer"      TEXT NOT NULL,
  "correction"  TEXT NOT NULL,
  "expected"    TEXT,
  "resolvedAt"  TIMESTAMP(3),
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "slackbot_corrections_pkey" PRIMARY KEY ("id")
);

-- 미처리 건을 오래된 순으로 훑는 것이 유일한 조회 패턴이다.
CREATE INDEX "slackbot_corrections_resolvedAt_createdAt_idx"
  ON "slackbot_corrections"("resolvedAt", "createdAt");
