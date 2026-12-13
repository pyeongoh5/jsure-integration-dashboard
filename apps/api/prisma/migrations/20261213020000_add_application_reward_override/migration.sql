-- 응모 단위 확정 보수(무상 참여 포함). null = 캠페인 보수 규칙대로.
ALTER TABLE "campaign_applications" ADD COLUMN "rewardOverrideJpy" INTEGER;
