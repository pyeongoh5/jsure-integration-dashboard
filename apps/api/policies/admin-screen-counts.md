---
title: 어드민 화면 숫자의 기준
category: 응모
keywords: 응모자 관리, 검토, 배지, 사이드바, 숫자, 건수, 몇 건, 화면, 어드민, 안 맞아, 다르다
---

어드민 사이드바에 붙는 숫자의 정확한 기준. **사람이 화면에서 보는 수와 봇의 답이
갈리면 안 된다.** 상태값 이름으로 짐작하지 말고 여기 적힌 조건을 그대로 쓴다.

## 응모자 관리 배지

**아직 제출물이 하나도 없는, 살아 있는 응모의 수.**

```sql
SELECT count(*) FROM campaign_applications a
WHERE a.status NOT IN ('CANCELLED', 'COMPLETED')
  AND NOT EXISTS (
    SELECT 1 FROM submitted_posts p WHERE p.application_id = a.id
  );
```

`APPLIED` 만 세는 것이 **아니다.** 승인·발송·배송완료·주문제출까지 전부 들어간다 —
투고를 아직 안 올린 건이면 상태와 무관하게 포함된다.

`status = 'APPLIED'` 로 세면 한참 작은 수가 나온다. 이 둘을 바꿔 쓰면 안 된다.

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

## 두 숫자는 겹치지 않는다

제출물 유무로 갈린다 — 없으면 응모자 관리, 있으면 검토. 더해서 "전체 처리 대기"
같은 하나의 숫자로 만들지 않는다.

## 숫자가 안 맞는다는 질문을 받으면

사용자가 "화면에는 7,950인데 왜 다르냐" 고 물으면 필터 조건을 되묻기 전에
**이 문서의 조건으로 먼저 다시 세어 본다.** 대개 기준이 달라서지 필터 때문이 아니다.
