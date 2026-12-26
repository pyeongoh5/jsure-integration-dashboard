---
title: 응모 상태
category: 응모
keywords: 응모, 상태, status, 진행, 단계, 승인, 반려, 취소, 배송, 수령
---

응모 한 건이 거치는 상태값과 그 뜻. `campaign_applications.status` 컬럼이다.

## 상태값

| 값 | 뜻 |
|---|---|
| `APPLIED` | 응모 접수됨. 아직 검토 전 |
| `REJECTED` | 응모가 반려됨 |
| `APPROVED` | 참여 승인됨 |
| `SHIPPED` | 제품 발송됨 |
| `DELIVERED` | 배송 완료됨 |
| `ORDER_SUBMITTED` | 가구매 주문 정보가 제출됨 (가구매 캠페인 전용) |
| `REVIEW_SUBMITTED` | 제출물(게시물·리뷰)이 제출됨 |
| `COMPLETED` | **정산까지 완료됨.** 정산 완료가 곧 캠페인 종료다 |
| `CANCELLED` | 참여가 취소됨 |

## 자주 묻는 구간

**수령 확인 대기** — `status = 'DELIVERED'` 이면서 `received_at` 이 비어 있는 건.
배송은 끝났는데 본인이 수령 확인을 하지 않은 상태다. 어드민 '응모자 관리'의
'수령 확인 대기' 와 같은 기준이며, 두 화면이 다른 수를 보이면 안 된다.

**취소 사유** — `cancel_reason_category` 는 **현재 취소 상태인 건에만** 값이 있다.
취소를 되돌리면 비워진다. 과거에 취소된 적이 있는지는 이 컬럼으로 알 수 없다.

분류값: `INFLUENCER_CIRCUMSTANCE`(응모자 사정), `COMMUNICATION_ISSUE`(연락 두절·소통 문제),
`PRODUCT_LOGISTICS_ISSUE`(제품·배송 문제), `OTHER`(기타).

**제출물 검토** — 응모 단위 전체 승인/반려는 `submission_review_status` 다.
`PENDING`(검토 대기) / `APPROVED`(승인) / `REJECTED`(반려).
`status` 와는 다른 축이므로 섞어 세지 않는다.

여기의 `PENDING` 은 **제출물 검토 대기**다. 정산 지급 대기·탈퇴 신청 대기와는
다른 값이다 — "대기 상태 구분" 문서 참고.

## COMPLETED 의 뜻

**정산 완료가 곧 캠페인 종료다.** 정산이 완료되면서 응모가 `COMPLETED` 로 넘어간다.
제출물 승인만으로는 넘어가지 않는다 — 그 단계에서는 `REVIEW_SUBMITTED` 에 머문다.

따라서 "완료된 응모" 는 정산까지 끝난 건을 뜻한다.
반려·취소된 건은 이 전환 대상이 아니며 상태가 그대로 유지된다.

## 가구매에는 배송 단계가 없다

`SHIPPED` / `DELIVERED` 는 **SNS·단순리뷰·앙케이트** 에서만 쓴다.
가구매(`FAKE_PURCHASE`)는 본인이 직접 구매하므로 발송·수령 단계가 없고,
`APPROVED` → `ORDER_SUBMITTED` 로 간다.

그래서 "수령 확인 대기" 집계에 가구매는 애초에 포함되지 않는다.
