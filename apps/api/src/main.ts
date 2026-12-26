import { NestFactory } from "@nestjs/core";
import { Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { AppModule } from "./app.module";

async function bootstrap() {
  // 슬랙 서명은 파싱된 JSON 이 아니라 받은 바이트 그대로를 대상으로 계산된다.
  // rawBody 를 켜두지 않으면 /api/slack/events 의 검증이 전부 실패한다.
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const config = app.get(ConfigService);

  // Railway 프록시 뒤에 있어 X-Forwarded-For 를 신뢰해야 req.ip 가 실제 클라이언트 IP 가 된다.
  // 프록시가 2홉 이상이라 1로는 엣지 IP 가 찍혀 true(맨 왼쪽 XFF)로 둔다 — 진단 용도라 스푸핑 위험 감수.
  app.getHttpAdapter().getInstance().set("trust proxy", true);

  app.setGlobalPrefix("api");

  app.enableCors({
    origin: config
      .get<string>("CORS_ORIGIN")
      ?.split(",")
      .map((s) => s.trim())
      .filter(Boolean) ?? true,
    credentials: true,
  });

  const port = config.get<number>("PORT") ?? 3000;
  await app.listen(port, "0.0.0.0");
  Logger.log(`API ready on http://localhost:${port}/api`, "Bootstrap");
}

bootstrap();
