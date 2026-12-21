-- 승인 전 취소 후 재응모를 허용한다. 취소 건은 이력으로 쌓이되 진행 중인 응모는
-- 캠페인당 1건뿐이어야 하므로, 전체 유니크를 취소 제외 부분 유니크로 바꾼다.
-- 기존 데이터는 전체 유니크를 통과한 상태라 충돌이 생기지 않는다.
DROP INDEX "campaign_applications_campaignId_influencerId_key";

CREATE UNIQUE INDEX "campaign_applications_one_active_per_influencer"
  ON "campaign_applications" ("campaignId", "influencerId")
  WHERE "status" <> 'CANCELLED';
