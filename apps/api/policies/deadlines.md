---
title: 기한 계산
category: 캠페인, 응모
keywords: 기한, 마감, 마감일, 투고, 게시, 인사이트, 지연, 모집, 주문, 며칠
---

캠페인·응모에서 쓰는 기한의 기준점과 계산식.

## 모집 기한

`campaigns.recruit_start_at` ~ `campaigns.recruit_end_at`.
"오늘 마감되는 캠페인" 은 `recruit_end_at` 이 오늘인 건을 뜻한다.

## 투고(게시) 기한

계산 순서가 있다. **`campaigns.publish_end_at` 이 있으면 그 값이 곧 기한이고,
기준점 + 일수 계산은 하지 않는다.** 없을 때만 아래 식을 쓴다.

**기준점 + `campaigns.posting_period_days` 일** (기본값 14일)

기준점은 캠페인 카테고리마다 다르다:

| 카테고리 | 기준점 |
|---|---|
| SNS | `campaign_applications.received_at` (수령 확인일) |
| 단순리뷰 | `campaign_applications.received_at` (수령 확인일) |
| 가구매 | `campaign_applications.order_submitted_at` (주문 제출일) |

- 기준점이 비어 있으면 기한이 시작되지 않은 것이다 — 지연으로 세지 않는다
- 앙케이트 캠페인에서는 앙케이트 작성 기한으로 해석한다

## 인사이트 제출 기한

**제출물 검토 완료일 + `campaigns.insight_period_days` 일.** SNS 캠페인 전용.

- 기준점: `campaign_applications.submission_reviewed_at`
- `insight_period_days` 가 0이면 검토 완료 즉시 제출 단계로 넘어간다
- 제출 여부는 `submitted_posts.insight_submitted_at` 이 비어 있는지로 본다

## 가구매 주문 기한

**승인일 + `campaigns.order_period_days` 일.** 가구매 캠페인 전용.

`order_period_days` 가 비어 있으면 **주문 마감이 없다** — 리마인더도 자동 취소도 동작하지 않는다.

## 게시 기간

`campaigns.publish_start_at` ~ `publish_end_at` 은 모집 기한과 다른 축이다.
둘은 항상 함께 설정되거나 함께 비어 있다. 비어 있으면 투고 시점 제약이 없다는 뜻이다.

`publish_end_at` 이 지난 뒤에도 **제출 자체는 허용된다.** 다만 위에 적었듯
기한 계산에서는 이 값이 우선한다.

## "지연" 의 기준

**기한 시각이 현재 시각을 지났고, 제출물이 한 건도 없으면 지연이다.**

- 날짜가 아니라 **시각** 단위로 비교한다. 기한이 오늘 14:00 이면 오늘 15:00 에 이미 지연이다
- 주말·공휴일을 빼지 않는다. 단순 일수 가산이다
- 경과 일수는 기한부터 현재까지를 24시간 단위로 내림한 값이다
- 제출물이 한 건이라도 있으면 지연 대상에서 빠진다

지연 집계 대상 상태는 카테고리별로 다르다 — SNS·단순리뷰는 `SHIPPED`/`DELIVERED`,
가구매는 `ORDER_SUBMITTED` 인 건만 본다.
