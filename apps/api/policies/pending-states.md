---
title: 대기 상태 구분
category: 응모, 정산
keywords: pending, 대기, 미처리, 보류, 승인대기, 검토대기, 지급대기, 처리할일
---

`PENDING` 은 서로 다른 네 가지 뜻으로 쓰인다. 어느 것인지 밝히지 않으면 섞어 세게 된다.

## 네 가지 PENDING

| 어디 | 뜻 | 조회 |
|---|---|---|
| `settlements.status` | **지급 대기** — 정산 금액이 아직 지급되지 않음 | `settlements` |
| `influencer_withdrawals.decision` | **탈퇴 신청 대기** — 승인·반려 결정 전 | `influencer_withdrawals` |
| `campaign_applications.submission_review_status` | **제출물 검토 대기** — 투고물을 아직 검토하지 않음 | `campaign_applications` |
| `admin_users.status` | **어드민 계정 승인 대기** — 운영자 계정 가입 승인 전 | `admin_users` |

## 어느 것인지 묻는다

"대기 건 몇 개야", "미처리 얼마나 남았어" 처럼 범위가 불분명한 질문에는
**합계를 내지 말고 어느 것인지 되묻는다.** 네 가지는 담당자도 처리 방법도 다르다.

되물을 때 쓸 표현:

> 어떤 대기를 말씀하시는 걸까요?
> - 정산 지급 대기
> - 탈퇴 신청 대기
> - 제출물 검토 대기

어드민 계정 승인 대기는 운영 담당자의 관심사가 아니므로 먼저 제시하지 않는다.
명시적으로 물었을 때만 답한다.

## 섞어 세지 않는다

네 값은 축이 다르다. 한 응모가 "제출물 검토 대기" 이면서 그 정산이 "지급 대기" 일 수 있다.
전부 더한 숫자는 아무 뜻도 없다 — 그런 합계를 만들지 않는다.

## 응모 상태와도 다르다

`campaign_applications.status` 에는 `PENDING` 이 없다. 응모 진행 단계는
`APPLIED` / `APPROVED` / `SHIPPED` 같은 값으로 나타난다. 자세한 건 "응모 상태" 문서 참고.
