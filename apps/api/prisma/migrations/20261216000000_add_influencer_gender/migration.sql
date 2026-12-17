-- 인플루언서 성별. 신규 가입은 필수지만 항목 도입 전 가입자는 값이 없어 NULL 을 허용한다.
CREATE TYPE "Gender" AS ENUM ('FEMALE', 'MALE');

ALTER TABLE "influencers" ADD COLUMN "gender" "Gender";
