-- 봇이 주고받은 질문과 답. 사람이 "틀렸다" 고 짚으면 그 행에 correction 이 채워진다.
-- 질문을 전부 남겨야 어떤 걸 묻는지 보이고, 정정이 어느 질문에 붙는지도 여기서 찾는다.
CREATE TABLE "slackbot_exchanges" (
  "id"          TEXT NOT NULL,
  "threadKey"   TEXT NOT NULL,
  "slackUserId" TEXT,
  "question"    TEXT NOT NULL,
  "answer"      TEXT NOT NULL,
  "createdAt"   TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "correction"  TEXT,
  "expected"    TEXT,
  "correctedAt" TIMESTAMP(3),
  "resolvedAt"  TIMESTAMP(3),

  CONSTRAINT "slackbot_exchanges_pkey" PRIMARY KEY ("id")
);

-- 정정이 들어오면 그 스레드의 가장 최근 답을 찾아 표시한다.
CREATE INDEX "slackbot_exchanges_threadKey_createdAt_idx"
  ON "slackbot_exchanges"("threadKey", "createdAt");

-- 미처리 정정을 훑는 조회.
CREATE INDEX "slackbot_exchanges_correctedAt_resolvedAt_idx"
  ON "slackbot_exchanges"("correctedAt", "resolvedAt");
