-- CreateEnum
CREATE TYPE "PopupLinkType" AS ENUM ('EXTERNAL', 'CAMPAIGN', 'NOTICE');

-- AlterTable
ALTER TABLE "attachments" ALTER COLUMN "kind" DROP DEFAULT;

-- AlterTable
ALTER TABLE "campaigns" ALTER COLUMN "productDetailUrls" DROP DEFAULT;

-- CreateTable
CREATE TABLE "popups" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "imageUrl" TEXT,
    "bodyText" TEXT,
    "linkType" "PopupLinkType" NOT NULL,
    "linkUrl" TEXT,
    "campaignId" TEXT,
    "noticeId" TEXT,
    "isActive" BOOLEAN NOT NULL DEFAULT false,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "authorId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "popups_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "popups_isActive_priority_startAt_idx" ON "popups"("isActive", "priority", "startAt");

-- RenameForeignKey
ALTER TABLE "attachments" RENAME CONSTRAINT "submitted_post_attachments_postId_fkey" TO "attachments_postId_fkey";

-- RenameForeignKey
ALTER TABLE "campaign_recruits" RENAME CONSTRAINT "campaign_sns_recruits_campaignId_fkey" TO "campaign_recruits_campaignId_fkey";

-- AddForeignKey
ALTER TABLE "popups" ADD CONSTRAINT "popups_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "admin_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "popups" ADD CONSTRAINT "popups_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "popups" ADD CONSTRAINT "popups_noticeId_fkey" FOREIGN KEY ("noticeId") REFERENCES "notices"("id") ON DELETE SET NULL ON UPDATE CASCADE;
