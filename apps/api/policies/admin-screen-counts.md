---
title: 어드민 화면 숫자의 기준
category: 응모
keywords: 응모자 관리, 검토, 배지, 사이드바, 숫자, 건수, 몇 건, 화면, 어드민, 안 맞아, 다르다
---

어드민 사이드바에 붙는 숫자의 정확한 기준. **사람이 화면에서 보는 수와 봇의 답이
갈리면 안 된다.** 상태값 이름으로 짐작하지 말고 여기 적힌 조건을 그대로 쓴다.

## 응모자 관리 배지

**검토 제출·정산 완료·취소를 제외한, 응모자 관리 목록에 노출되는 응모의 수.**

```sql
SELECT count(*) FROM campaign_applications a
WHERE a.status NOT IN ('CANCELLED', 'COMPLETED', 'REVIEW_SUBMITTED');
```

`APPLIED` 만 세는 것이 **아니다.** 승인·발송·배송완료·주문제출까지 전부 들어간다.

`status = 'APPLIED'` 로 세면 한참 작은 수가 나온다. 이 둘을 바꿔 쓰면 안 된다.

제출물(`submitted_posts`) 존재 여부로 거르지 않는다 — 검토 전환(`REVIEW_SUBMITTED`)
전에 제출물만 먼저 생기는 케이스가 있어, `NOT EXISTS` 로 세면 목록보다 적게 나온다.

## 검토

**제출물이 있고 아직 검토 화면에 남아 있는 응모의 수.**

```sql
SELECT count(*) FROM campaign_applications a
WHERE EXISTS (
    SELECT 1 FROM submitted_posts p WHERE p.application_id = a.id
  )
  AND a.status <> 'CANCELLED'
  AND (
    a.submission_review_status IN ('PENDING', 'REJECTED')
    OR (
      a.submission_review_status = 'APPROVED'
      AND NOT EXISTS (
        SELECT 1 FROM settlements s WHERE s.application_id = a.id
      )
    )
  );
```

정산 유무가 **검수 상태에 따라서만** 걸린다. 승인된 건은 정산이 생기면 화면에서
빠지지만, 검토 대기·반려 건은 정산이 있어도 남는다. "정산이 없는 건" 으로 단순화하면
숫자가 어긋난다.

**세는 단위는 응모다.** 투고물(`submitted_posts`) 행이 아니다. 한 응모에 게시물이
여러 건 달릴 수 있어 투고물을 세면 수가 크게 부풀려진다.

**강제 취소 건은 뺀다.** 취소해도 제출물은 남지만 검수 대상이 아니다.

## 검토 화면의 상태 필터

상태 칩을 걸어도 위의 기본 조건(제출물 있음 + 취소 아님)은 그대로 남는다.
거기에 아래 규칙 하나가 더해질 뿐이다.

| 화면 상태 | 추가 조건 |
|---|---|
| 검토 대기 | `submission_review_status = 'PENDING'` |
| 반려 | `REJECTED` 이고 인사이트 미제출 게시물이 있음 |
| 반려(되돌릴 수 없음) | `REJECTED` 이고 모든 게시물 인사이트 제출됨 |
| 인사이트 대기 | `APPROVED` + 인사이트 미제출 있음 + 정산 없음 |
| 인사이트 제출됨 | `APPROVED` + 모든 인사이트 제출 + 정산 없음 |

예: "검토 대기" 칩을 건 화면의 숫자는

```sql
SELECT count(*) FROM campaign_applications a
WHERE EXISTS (SELECT 1 FROM submitted_posts p WHERE p.application_id = a.id)
  AND a.status <> 'CANCELLED'
  AND a.submission_review_status = 'PENDING';
```

## 함정 — submission_review_status 만으로 세지 않는다

**이 컬럼의 기본값이 `PENDING` 이다.** 응모가 만들어지는 순간부터 그 값이고,
투고물을 한 건도 올리지 않은 응모까지 전부 `PENDING` 이다. 그냥 세면 수천 건이 나온다.

실제로 "투고 검토가 필요한 건" 을 묻는 질문에 이렇게 갈렸다:

| 센 방식 | 결과 |
|---|---|
| `submission_review_status = 'PENDING'` 만 | 8,163 — **전부 틀림** |
| 제출물 존재까지 더함 | 24 — 취소 건이 섞임 |
| 제출물 존재 + 취소 제외 | **22 — 화면과 같음** |

`submission_review_status` 는 항상 **제출물 존재**, **취소 제외** 와 함께 쓴다.
둘 중 하나라도 빠지면 틀린 숫자가 나온다.

## 두 숫자는 겹치지 않는다

`status` 가 `REVIEW_SUBMITTED` 로 넘어갔는지로 갈린다 — 그 전이면 응모자 관리,
넘어갔으면 검토다. 제출물 유무로 가르지 않는다. 검토 전환 전에 제출물만 먼저
생기는 케이스가 있어서다.

더해서 "전체 처리 대기" 같은 하나의 숫자로 만들지 않는다.

## 숫자가 안 맞는다는 질문을 받으면

사용자가 "화면에는 7,950인데 왜 다르냐" 고 물으면 필터 조건을 되묻기 전에
**이 문서의 조건으로 먼저 다시 세어 본다.** 대개 기준이 달라서지 필터 때문이 아니다.
