import { randomUUID } from "node:crypto";
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  UPLOAD_MAX_BYTES,
  JWIN_MEDIA_MAX_BYTES,
  maxBytesForAttachmentKind,
  type CampaignThumbnailUploadPresignRequest,
  type CampaignThumbnailUploadPresignResponse,
  type AdminInsightScreenshotPresignRequest,
  type InsightAttachmentInput,
  type InsightUploadPresignRequest,
  type InsightUploadPresignResponse,
  type InfluencerAttachmentPresignRequest,
  type InfluencerAttachmentPresignResponse,
  type CampaignImageUploadPresignRequest,
  type CampaignImageUploadPresignResponse,
  type NoticeImageUploadPresignRequest,
  type NoticeImageUploadPresignResponse,
  type PopupImageUploadPresignRequest,
  type PopupImageUploadPresignResponse,
  type JwinMediaUploadPresignRequest,
  type JwinMediaUploadPresignResponse,
  type Attachment as SharedAttachment,
  type AttachmentKind,
} from "@jsure/shared";
import { PrismaService } from "../prisma/prisma.service";
import { R2Service } from "../r2/r2.service";

const PRESIGN_EXPIRES_SEC = 300;
/**
 * 투고 동영상은 수백 MB 를 모바일 회선으로 올린다 — 이미지와 같은 5분이면 업로드
 * 도중 서명이 만료된다(재시도도 멀티파트도 없어 처음부터 다시 올려야 한다).
 */
const POST_VIDEO_PRESIGN_EXPIRES_SEC = 1800;
const VIEW_EXPIRES_SEC = 3600;
// 공개 자산이 공개 URL 미설정으로 presign 에 fallback 할 때의 만료 — 화면에 오래 남아도 깨지지 않게 24시간.
const PUBLIC_FALLBACK_EXPIRES_SEC = 86400;

function extOf(contentType: string): string {
  switch (contentType) {
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    case "video/mp4":
      return "mp4";
    case "video/quicktime":
      return "mov";
    default:
      return "bin";
  }
}

/**
 * 투고 동영상 키 접두사. 어드민이 복사해 외부에 전달하는 공유 URL 이 이 경로에서
 * 파생되므로, 응모 id 를 섞지 않고 평평하게 둔다 — 공유 링크에 내부 id 가 드러나지 않는다.
 */
export const SUBMISSION_VIDEO_PREFIX = "submission-videos/";

/**
 * 응모 첨부 이미지의 키 접두사. 응모 생성 시 이 접두사로 소유자를 확인하므로,
 * 발급과 검증이 같은 규칙을 쓰도록 한곳에서 만든다.
 */
export function applyImagePrefix(influencerId: string): string {
  return `attachments/apply/${influencerId}/`;
}

function applyImageObjectKey(influencerId: string, ext: string): string {
  return `${applyImagePrefix(influencerId)}${randomUUID()}.${ext}`;
}

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly r2: R2Service,
    private readonly config: ConfigService,
  ) {}

  /**
   * 표시용 URL 변환은 목록 응답 조립 도중에 일어난다. R2 미설정·일시 장애로
   * presign 이 실패하면 캠페인 목록 전체가 500 이 되므로, 이 경로에서는 실패를
   * 삼키고 null 을 돌려준다 — 썸네일 하나가 앱의 캠페인 조회를 막으면 안 된다.
   */
  private async presignForViewOrNull(objectKey: string): Promise<string | null> {
    try {
      return await this.r2.presignGet(objectKey, PUBLIC_FALLBACK_EXPIRES_SEC);
    } catch (cause) {
      this.logger.warn(
        `표시용 URL 변환 실패 — 키를 건너뜁니다: ${objectKey} (${String(cause)})`,
      );
      return null;
    }
  }

  async presignInsightUpload(
    influencerId: string,
    body: InsightUploadPresignRequest,
  ): Promise<InsightUploadPresignResponse> {
    if (body.sizeBytes > UPLOAD_MAX_BYTES) {
      throw new BadRequestException("파일 크기 한도를 초과했습니다");
    }
    const application = await this.prisma.campaignApplication.findUnique({
      where: { id: body.applicationId },
      select: { influencerId: true, subTypes: true },
    });
    if (!application) throw new NotFoundException("Application not found");
    if (application.influencerId !== influencerId) {
      throw new ForbiddenException();
    }
    if (!application.subTypes.includes(body.subType)) {
      throw new BadRequestException("응모한 SNS 와 일치하지 않습니다");
    }

    return this.buildInsightPresign(body);
  }

  /**
   * 어드민이 인사이트 스크린샷을 교체·추가할 때. 소유권 검사 대신 응모 존재만
   * 확인한다 — 어드민 인증은 컨트롤러 가드가 이미 보장한다.
   */
  async presignAdminInsightUpload(
    body: AdminInsightScreenshotPresignRequest,
  ): Promise<InsightUploadPresignResponse> {
    if (body.sizeBytes > UPLOAD_MAX_BYTES) {
      throw new BadRequestException("파일 크기 한도를 초과했습니다");
    }
    const application = await this.prisma.campaignApplication.findUnique({
      where: { id: body.applicationId },
      select: { id: true },
    });
    if (!application) throw new NotFoundException("Application not found");

    return this.buildInsightPresign(body);
  }

  private async buildInsightPresign(
    body: AdminInsightScreenshotPresignRequest | InsightUploadPresignRequest,
  ): Promise<InsightUploadPresignResponse> {
    const objectKey =
      `insights/${body.applicationId}/${body.subType}/` +
      `${randomUUID()}.${extOf(body.contentType)}`;

    const uploadUrl = await this.r2.presignPut(
      {
        objectKey,
        contentType: body.contentType,
        contentLength: body.sizeBytes,
      },
      PRESIGN_EXPIRES_SEC,
    );

    return { objectKey, uploadUrl, expiresInSec: PRESIGN_EXPIRES_SEC };
  }

  async presignInfluencerAttachment(
    influencerId: string,
    body: InfluencerAttachmentPresignRequest,
  ): Promise<InfluencerAttachmentPresignResponse> {
    if (body.sizeBytes > maxBytesForAttachmentKind(body.kind)) {
      throw new BadRequestException("파일 크기 한도를 초과했습니다");
    }

    // 응모 전 첨부라 검사할 응모가 없다. 키에 인플루언서 id 를 넣어 두면 응모
    // 생성 시점에 "내가 올린 객체인지" 를 경로만으로 확인할 수 있다.
    if (body.kind === "APPLY_IMAGE") {
      return this.buildAttachmentPresign(
        applyImageObjectKey(influencerId, extOf(body.contentType)),
        body,
      );
    }
    if (!body.applicationId) {
      throw new BadRequestException("응모를 찾을 수 없습니다");
    }

    const application = await this.prisma.campaignApplication.findUnique({
      where: { id: body.applicationId },
      select: {
        influencerId: true,
        campaign: {
          select: { category: true, videoSubmissionEnabled: true },
        },
      },
    });
    if (!application) throw new NotFoundException("Application not found");
    if (application.influencerId !== influencerId) {
      throw new ForbiddenException();
    }

    const category = application.campaign.category;
    if (body.kind === "POST_VIDEO") {
      // 동영상은 SNS 투고 제출 단계에만 있다 — 다른 카테고리에는 올릴 자리가 없다.
      if (category !== "SNS" || !application.campaign.videoSubmissionEnabled) {
        throw new BadRequestException(
          "이 캠페인은 동영상 파일을 받지 않습니다",
        );
      }
      return this.buildAttachmentPresign(
        `${SUBMISSION_VIDEO_PREFIX}${randomUUID()}.${extOf(body.contentType)}`,
        body,
        POST_VIDEO_PRESIGN_EXPIRES_SEC,
      );
    }
    if (body.kind === "ORDER_RECEIPT") {
      if (category !== "FAKE_PURCHASE") {
        throw new BadRequestException(
          "이 첨부 타입은 가구매 리뷰 캠페인에서만 사용할 수 있습니다",
        );
      }
    }
    if (body.kind === "REVIEW_SCREENSHOT") {
      if (category !== "FAKE_PURCHASE" && category !== "SIMPLE_REVIEW") {
        throw new BadRequestException(
          "이 첨부 타입은 리뷰 캠페인에서만 사용할 수 있습니다",
        );
      }
    }
    if (body.kind === "INSIGHT_SCREENSHOT" && category !== "SNS") {
      throw new BadRequestException(
        "이 첨부 타입은 SNS 캠페인에서만 사용할 수 있습니다",
      );
    }

    return this.buildAttachmentPresign(
      `attachments/${body.applicationId}/${body.kind}/` +
        `${randomUUID()}.${extOf(body.contentType)}`,
      body,
    );
  }

  private async buildAttachmentPresign(
    objectKey: string,
    body: { contentType: string; sizeBytes: number },
    expiresInSec: number = PRESIGN_EXPIRES_SEC,
  ): Promise<InfluencerAttachmentPresignResponse> {
    const uploadUrl = await this.r2.presignPut(
      {
        objectKey,
        contentType: body.contentType,
        contentLength: body.sizeBytes,
      },
      expiresInSec,
    );
    return { objectKey, uploadUrl, expiresInSec };
  }

  async presignCampaignThumbnailUpload(
    body: CampaignThumbnailUploadPresignRequest,
  ): Promise<CampaignThumbnailUploadPresignResponse> {
    if (body.sizeBytes > UPLOAD_MAX_BYTES) {
      throw new BadRequestException("파일 크기 한도를 초과했습니다");
    }
    const objectKey = `campaigns/${randomUUID()}.${extOf(body.contentType)}`;
    const [uploadUrl, viewUrl] = await Promise.all([
      this.r2.presignPut(
        {
          objectKey,
          contentType: body.contentType,
          contentLength: body.sizeBytes,
        },
        PRESIGN_EXPIRES_SEC,
      ),
      Promise.resolve(
        this.r2.publicUrl(objectKey) ??
          this.r2.presignGet(objectKey, VIEW_EXPIRES_SEC),
      ),
    ]);
    return { objectKey, uploadUrl, viewUrl, expiresInSec: PRESIGN_EXPIRES_SEC };
  }

  async presignNoticeImageUpload(
    body: NoticeImageUploadPresignRequest,
  ): Promise<NoticeImageUploadPresignResponse> {
    if (body.sizeBytes > UPLOAD_MAX_BYTES) {
      throw new BadRequestException("파일 크기 한도를 초과했습니다");
    }
    const objectKey = `notices/${randomUUID()}.${extOf(body.contentType)}`;
    const [uploadUrl, viewUrl] = await Promise.all([
      this.r2.presignPut(
        {
          objectKey,
          contentType: body.contentType,
          contentLength: body.sizeBytes,
        },
        PRESIGN_EXPIRES_SEC,
      ),
      Promise.resolve(
        this.r2.publicUrl(objectKey) ??
          this.r2.presignGet(objectKey, VIEW_EXPIRES_SEC),
      ),
    ]);
    return { objectKey, uploadUrl, viewUrl, expiresInSec: PRESIGN_EXPIRES_SEC };
  }

  async presignPopupImageUpload(
    body: PopupImageUploadPresignRequest,
  ): Promise<PopupImageUploadPresignResponse> {
    if (body.sizeBytes > UPLOAD_MAX_BYTES) {
      throw new BadRequestException("파일 크기 한도를 초과했습니다");
    }
    const objectKey = `popups/${randomUUID()}.${extOf(body.contentType)}`;
    const [uploadUrl, viewUrl] = await Promise.all([
      this.r2.presignPut(
        {
          objectKey,
          contentType: body.contentType,
          contentLength: body.sizeBytes,
        },
        PRESIGN_EXPIRES_SEC,
      ),
      Promise.resolve(
        this.r2.publicUrl(objectKey) ??
          this.r2.presignGet(objectKey, VIEW_EXPIRES_SEC),
      ),
    ]);
    return { objectKey, uploadUrl, viewUrl, expiresInSec: PRESIGN_EXPIRES_SEC };
  }

  async presignCampaignImageUpload(
    body: CampaignImageUploadPresignRequest,
  ): Promise<CampaignImageUploadPresignResponse> {
    if (body.sizeBytes > UPLOAD_MAX_BYTES) {
      throw new BadRequestException("파일 크기 한도를 초과했습니다");
    }
    const objectKey =
      `campaigns/rich/${randomUUID()}.${extOf(body.contentType)}`;
    const [uploadUrl, viewUrl] = await Promise.all([
      this.r2.presignPut(
        {
          objectKey,
          contentType: body.contentType,
          contentLength: body.sizeBytes,
        },
        PRESIGN_EXPIRES_SEC,
      ),
      Promise.resolve(
        this.r2.publicUrl(objectKey) ??
          this.r2.presignGet(objectKey, VIEW_EXPIRES_SEC),
      ),
    ]);
    return { objectKey, uploadUrl, viewUrl, expiresInSec: PRESIGN_EXPIRES_SEC };
  }

  async presignJwinMediaUpload(
    body: JwinMediaUploadPresignRequest,
  ): Promise<JwinMediaUploadPresignResponse> {
    if (body.sizeBytes > JWIN_MEDIA_MAX_BYTES) {
      throw new BadRequestException("파일 크기 한도를 초과했습니다");
    }
    const basename = `${randomUUID()}.${extOf(body.contentType)}`;
    const objectKey = `jwin/media/${basename}`;
    const uploadUrl = await this.r2.presignPut(
      { objectKey, contentType: body.contentType, contentLength: body.sizeBytes },
      PRESIGN_EXPIRES_SEC,
    );
    // J-WIN 미디어는 jwin-api가 게시 시각마다 fetch하므로 만료 URL을 쓰면 후반 게시가 실패한다.
    // 버킷을 공개로 돌리는 대신, 이 API 자신의 영구 URL(/uploads/jwin-media/:objectName)을
    // viewUrl로 내려주고, 실제 요청이 올 때마다 짧은 유효시간의 presigned GET으로 302 리다이렉트한다.
    // API_PUBLIC_BASE_URL이 없으면 이 영구 URL 자체를 만들 수 없으므로 발급을 막는다.
    const viewUrl = `${this.apiPublicBaseUrl()}/uploads/jwin-media/${basename}`;
    return { objectKey, uploadUrl, viewUrl, expiresInSec: PRESIGN_EXPIRES_SEC };
  }

  private apiPublicBaseUrl(): string {
    const base = this.config
      .get<string>("API_PUBLIC_BASE_URL")
      ?.replace(/\/+$/, "");
    if (!base) {
      throw new InternalServerErrorException(
        "API_PUBLIC_BASE_URL이 설정되지 않아 공개 URL을 발급할 수 없습니다",
      );
    }
    return base;
  }

  /**
   * 투고 동영상의 공유용 URL. 어드민이 복사해 외부(클라이언트사)에 그대로 넘기므로
   * 만료가 없어야 한다 — J-WIN 미디어와 같은 방식으로, 요청이 올 때마다 이 API 가
   * 짧은 presigned GET 으로 302 리다이렉트한다.
   * 공개 URL 을 만들 수 없는 환경에서는 목록 자체를 깨뜨리지 않도록 null 을 돌려준다.
   * 리포트 내보내기도 같은 URL 을 쓰므로 공개 메서드다.
   */
  submissionVideoShareUrl(objectKey: string): string | null {
    const basename = objectKey.slice(SUBMISSION_VIDEO_PREFIX.length);
    try {
      return `${this.apiPublicBaseUrl()}/uploads/submission-video/${basename}`;
    } catch {
      this.logger.warn(
        `공유 URL 을 만들 수 없어 건너뜁니다: ${objectKey} (API_PUBLIC_BASE_URL 미설정)`,
      );
      return null;
    }
  }

  /**
   * 본문 HTML 의 `<img src="r2:<objectKey>">` 를 presigned GET URL 로 치환.
   * 재편집/재저장 라운드트립을 위해 `data-r2-key` 속성으로 원본 key 를 보존한다.
   * 공지/캠페인 등 r2 객체 키를 임베드한 HTML 전반에 사용 가능.
   */
  async resolveR2ImagesInHtml(html: string): Promise<string> {
    const matches = Array.from(html.matchAll(/r2:([A-Za-z0-9/_.\-]+)/g));
    if (matches.length === 0) return html;
    const keys = Array.from(
      new Set(matches.map((match) => match[1]).filter((key): key is string => Boolean(key))),
    );
    const entries = await Promise.all(
      keys.map(
        async (key) =>
          [
            key,
            this.r2.publicUrl(key) ?? (await this.presignForViewOrNull(key)),
          ] as const,
      ),
    );
    // 변환 실패한 키는 map 에 담지 않아 원문 r2: 토큰이 그대로 남는다.
    const map = new Map(
      entries.filter((entry): entry is readonly [string, string] =>
        entry[1] !== null,
      ),
    );

    // 1) <img src="r2:KEY" ...> → <img src="<presigned>" data-r2-key="KEY" ...>
    let out = html.replace(
      /<img\b([^>]*)\bsrc="r2:([A-Za-z0-9/_.\-]+)"([^>]*)>/g,
      (_full, before: string, key: string, after: string) => {
        const url = map.get(key);
        if (!url) return _full;
        return `<img${before} src="${url}" data-r2-key="${key}"${after}>`;
      },
    );
    // 2) <img> 밖에 있는 그대로의 r2:KEY 토큰 (anchor href 등) 도 치환
    out = out.replace(/r2:([A-Za-z0-9/_.\-]+)/g, (full, key: string) =>
      map.get(key) ?? full,
    );
    return out;
  }

  /**
   * 캠페인 응답에서 썸네일 키를 표시용 URL로 변환.
   * - 외부 URL이거나 빈 값이면 그대로 반환
   * - R2_PUBLIC_BASE_URL 설정 시 만료 없는 공개 URL, 미설정이면 presigned GET fallback
   */
  async resolveCampaignThumbnailUrl(
    raw: string | null,
  ): Promise<string | null> {
    if (!raw) return null;
    if (raw.startsWith("http://") || raw.startsWith("https://")) return raw;
    return this.r2.publicUrl(raw) ?? (await this.presignForViewOrNull(raw));
  }

  /**
   * 인사이트 제출 시 첨부 키 목록을 받아 검증 후 DB에 attachment row 생성.
   * postId는 인사이트 저장된 직후의 SubmittedPost.id.
   */
  async attachInsightUploads(
    postId: string,
    attachments: InsightAttachmentInput[],
  ): Promise<void> {
    if (attachments.length === 0) return;

    for (const attachment of attachments) {
      if (
        !attachment.objectKey.startsWith("insights/") &&
        !attachment.objectKey.startsWith("attachments/")
      ) {
        throw new BadRequestException("잘못된 객체 경로입니다");
      }
      const head = await this.r2.headObject(attachment.objectKey).catch(() => null);
      if (!head) {
        throw new BadRequestException(
          `업로드 객체를 찾을 수 없습니다: ${attachment.objectKey}`,
        );
      }
      if (head.contentLength !== null && head.contentLength > UPLOAD_MAX_BYTES) {
        throw new BadRequestException("파일 크기 한도를 초과했습니다");
      }
    }

    const post = await this.prisma.submittedPost.findUnique({
      where: { id: postId },
      select: { applicationId: true },
    });
    if (!post) throw new NotFoundException("Post not found");
    await this.prisma.attachment.createMany({
      data: attachments.map((attachment) => ({
        kind: "INSIGHT_SCREENSHOT" as const,
        applicationId: post.applicationId,
        postId,
        objectKey: attachment.objectKey,
        contentType: attachment.contentType,
        sizeBytes: attachment.sizeBytes,
      })),
      skipDuplicates: true,
    });
  }

  /**
   * 인플루언서 첨부 업로드 검증 — R2 HEAD 로 실제 업로드 여부 및 크기 확인.
   */
  async verifyAttachmentUploads(
    attachments: { objectKey: string; sizeBytes: number }[],
    requiredPrefix: string,
    maxBytes: number = UPLOAD_MAX_BYTES,
  ): Promise<void> {
    for (const attachment of attachments) {
      if (!attachment.objectKey.startsWith(requiredPrefix)) {
        throw new BadRequestException("잘못된 객체 경로입니다");
      }
      const head = await this.r2
        .headObject(attachment.objectKey)
        .catch(() => null);
      if (!head) {
        throw new BadRequestException(
          `업로드 객체를 찾을 수 없습니다: ${attachment.objectKey}`,
        );
      }
      if (head.contentLength !== null && head.contentLength > maxBytes) {
        throw new BadRequestException("파일 크기 한도를 초과했습니다");
      }
    }
  }

  /**
   * attachment 행을 presigned GET URL 과 함께 응답 모양으로 변환한다.
   * presign 이 실패해도 viewUrl 만 null 로 두고 목록 자체는 내려준다 — 미리보기
   * 하나 때문에 응모 조회가 통째로 실패하면 안 된다.
   */
  async toAttachmentResponses(
    rows: {
      id: string;
      kind: AttachmentKind;
      objectKey: string;
      contentType: string;
      sizeBytes: number;
      uploadedAt: Date;
    }[],
  ): Promise<SharedAttachment[]> {
    return Promise.all(
      rows.map(async (row) => ({
        id: row.id,
        kind: row.kind,
        objectKey: row.objectKey,
        contentType: row.contentType,
        sizeBytes: row.sizeBytes,
        uploadedAt: row.uploadedAt.toISOString(),
        // 투고 동영상만 만료 없는 공유 URL — 어드민이 그대로 복사해 외부에 넘긴다.
        viewUrl: row.objectKey.startsWith(SUBMISSION_VIDEO_PREFIX)
          ? this.submissionVideoShareUrl(row.objectKey)
          : await this.r2
              .presignGet(row.objectKey, VIEW_EXPIRES_SEC)
              .catch(() => null),
      })),
    );
  }

  /**
   * admin 조회용 — DB에 저장된 attachment를 presigned GET URL과 함께 반환.
   */
  async listAttachmentsForPost(postId: string): Promise<SharedAttachment[]> {
    const rows = await this.prisma.attachment.findMany({
      where: { postId },
      orderBy: { uploadedAt: "asc" },
    });
    return this.toAttachmentResponses(rows);
  }
}
