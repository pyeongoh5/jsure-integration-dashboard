import { Controller, Get, NotFoundException, Param, Redirect } from "@nestjs/common";
import { R2Service } from "../r2/r2.service";
import { SUBMISSION_VIDEO_PREFIX } from "./uploads.service";

// 어드민이 이 URL 을 복사해 클라이언트사에 그대로 전달하므로 만료가 있으면 안 된다.
// presigned GET 을 저장해 두는 대신, 요청이 올 때마다 짧은 유효시간으로 새로 발급해
// 302 리다이렉트한다 — 리다이렉트 직후 바로 따라가므로 수 분이면 충분하다.
const REDIRECT_PRESIGN_EXPIRES_SEC = 300;

// submission-videos/${randomUUID()}.${ext} 형태로만 발급되므로 그 형태와 정확히
// 일치하는 이름만 허용한다. 경로 순회나 버킷 내 임의 키 접근을 차단한다.
// 확장자는 uploads.service 의 extOf 가 POST_VIDEO 허용 MIME 에서 만들어내는 값들이다.
const OBJECT_NAME_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(mp4|mov|png|jpg|webp)$/i;

// 인증 가드를 의도적으로 붙이지 않는다 — 외부 협력사가 로그인 없이 열어야 하는 공유
// 링크이고, 추측 불가능한 UUID 가 접근 제어 역할을 한다.
@Controller("uploads/submission-video")
export class SubmissionVideoController {
  constructor(private readonly r2: R2Service) {}

  @Get(":objectName")
  @Redirect()
  async getVideo(
    @Param("objectName") objectName: string,
  ): Promise<{ url: string; statusCode: number }> {
    if (!OBJECT_NAME_PATTERN.test(objectName)) {
      throw new NotFoundException("존재하지 않는 첨부입니다");
    }
    const url = await this.r2.presignGet(
      `${SUBMISSION_VIDEO_PREFIX}${objectName}`,
      REDIRECT_PRESIGN_EXPIRES_SEC,
    );
    return { url, statusCode: 302 };
  }
}
