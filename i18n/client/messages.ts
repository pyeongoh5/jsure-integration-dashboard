export const messages = {
  components: {
    bottomTab: {
      search: { jp: "探す", kr: "찾기1" },
      applications: { jp: "応募履歴", kr: "지원 내역" },
      notices: { jp: "お知らせ", kr: "알림" },
      myPage: { jp: "マイページ", kr: "마이페이지" },
    },
    wizardFooter: {
      next: { jp: "次へ", kr: "다음" },
      back: { jp: "戻る", kr: "뒤로" },
      submitting: { jp: "送信中…", kr: "전송 중…" },
    },
    formField: {
      defaultError: { jp: "入力内容を確認してください", kr: "입력 내용을 확인해 주세요" },
    },
    pageHeader: {
      backAriaLabel: { jp: "戻る", kr: "뒤로" },
    },
    toast: {
      closeAriaLabel: { jp: "閉じる", kr: "닫기" },
    },
  },
  upload: {
    invalidType: {
      jp: "PNG, JPEG, WebP 形式のみアップロードできます",
      kr: "PNG, JPEG, WebP 형식만 업로드할 수 있습니다",
    },
    oversizedPrefix: { jp: "ファイルサイズが大きすぎます (", kr: "파일 크기가 너무 큽니다 (" },
    oversizedSuffix: { jp: "MB以下)", kr: "MB 이하)" },
    failed: { jp: "アップロードに失敗しました", kr: "업로드에 실패했습니다" },
  },
  auth: {
    terms: {
      agreeAll: { jp: "すべての項目に同意します", kr: "모든 항목에 동의합니다" },
      uncheckAriaLabel: { jp: "解除", kr: "해제" },
      checkAriaLabel: { jp: "同意", kr: "동의" },
      requiredTag: { jp: "[必須]", kr: "[필수]" },
    },
    snsAccount: {
      followerCount: { jp: "フォロワー数", kr: "팔로워 수" },
    },
  },
  campaign: {
    card: {
      ended: { jp: "終了", kr: "종료" },
      full: { jp: "募集終了", kr: "모집 완료" },
      upcoming: { jp: "開始前", kr: "시작 전" },
      upcomingStart: { jp: "開始予定", kr: "시작 예정" },
      restricted: { jp: "一部公開", kr: "일부 공개" }, // new
      followerLabel: { jp: "フォロワー", kr: "팔로워" },
      subscriberLabel: { jp: "登録者", kr: "구독자" },
      instagramFeed: { jp: "フィード", kr: "피드" },
      instagramReels: { jp: "リール", kr: "릴스" },
      followerMinSuffix: { jp: "人以上", kr: "명 이상" },
      noLimit: { jp: "制限なし", kr: "제한 없음" },
      yenSuffix: { jp: "円", kr: "엔" },
      recruitPrefix: { jp: "募集", kr: "모집" },
      peopleSuffix: { jp: "名", kr: "명" },
      capacityLabel: { jp: "募集定員", kr: "모집 정원" },
    },
    category: {
      sns: { jp: "SNS", kr: "SNS" },
      fakePurchase: { jp: "Qoo10 購入型レビュー", kr: "Qoo10 구입형 리뷰" },
      simpleReview: { jp: "LIPS / @cosme", kr: "립스/앳코스메" },
      survey: { jp: "アンケート", kr: "앙케이트" }, // new
    },
    subType: {
      qoo10: { jp: "Qoo10", kr: "Qoo10" },
      lips: { jp: "LIPS", kr: "LIPS" },
      atcosme: { jp: "@cosme", kr: "@cosme" },
    },
    detail: {
      productUrl: { jp: "商品ページ", kr: "상품 페이지" },
      expectedSettlement: { jp: "精算予定金額", kr: "예상 정산액" },
      productPrice: { jp: "商品価格", kr: "상품 가격" },
      reviewChannels: { jp: "レビューチャンネル", kr: "리뷰 채널" },
    },
  },
  me: {
    // new
    gender: {
      label: { jp: "性別", kr: "성별" },
      female: { jp: "女性", kr: "여성" },
      male: { jp: "男性", kr: "남성" },
    },
    address: {
      heading: { jp: "住所", kr: "주소" },
      postalCodeLabel: { jp: "郵便番号", kr: "우편번호" },
      postalCodeError: { jp: "郵便番号は7桁", kr: "우편번호는 7자리" },
      lookupLoading: { jp: "住所を検索中…", kr: "주소 검색 중…" },
      lookupNotFound: {
        jp: "該当する住所が見つかりませんでした",
        kr: "해당하는 주소를 찾지 못했습니다",
      },
      lookupError: {
        jp: "住所検索に失敗しました。手動で入力してください",
        kr: "주소 검색에 실패했습니다. 직접 입력해 주세요",
      },
      postalHint: {
        jp: "例: 150-0001 （郵便番号から住所が自動入力されます）",
        kr: "예: 150-0001 (입력하면 자동으로 채워집니다)",
      },
      prefectureLabel: { jp: "都道府県", kr: "도도부현" },
      prefectureError: { jp: "都道府県を選択してください", kr: "도도부현을 선택해 주세요" },
      prefecturePlaceholder: { jp: "選択してください", kr: "선택해 주세요" },
      cityLabel: { jp: "市区町村", kr: "시구정촌" },
      cityError: { jp: "市区町村は必須", kr: "시구정촌은 필수" },
      cityPlaceholder: { jp: "渋谷区神宮前", kr: "시부야구 진구마에" },
      addressLine1Label: { jp: "番地", kr: "지번" },
      addressLine1Error: { jp: "番地は必須", kr: "지번은 필수" },
      addressLine1Placeholder: { jp: "1-2-3", kr: "1-2-3" },
      addressLine2Label: { jp: "建物名・部屋番号 (任意)", kr: "건물명·호수 (선택)" },
      addressLine2Placeholder: { jp: "ABCビル 502号室", kr: "ABC빌딩 502호" },
    },
    country: {
      label: { jp: "国", kr: "국가" },
      // 키 이름을 jp/kr 로 두면 로케일 키와 겹쳐 검증기가 leaf 로 오인한다.
      japan: { jp: "日本", kr: "일본" },
      korea: { jp: "韓国", kr: "한국" },
      cancel: { jp: "キャンセル", kr: "취소" },
      confirm: { jp: "変更する", kr: "변경" },
      confirmAddressToJp: {
        jp: "日本の住所に切り替えると、入力済みの韓国の住所はすべて削除されます。続けますか？",
        kr: "일본 주소로 전환하면 입력하신 한국 주소가 모두 지워집니다. 계속하시겠습니까?",
      },
      confirmAddressToKr: {
        jp: "韓国の住所に切り替えると、入力済みの日本の住所はすべて削除されます。続けますか？",
        kr: "한국 주소로 전환하면 입력하신 일본 주소가 모두 지워집니다. 계속하시겠습니까?",
      },
      confirmBankToJp: {
        jp: "日本の口座に切り替えると、入力済みの韓国の口座情報はすべて削除されます。続けますか？",
        kr: "일본 계좌로 전환하면 입력하신 한국 계좌 정보가 모두 지워집니다. 계속하시겠습니까?",
      },
      confirmBankToKr: {
        jp: "韓国の口座に切り替えると、入力済みの日本の口座情報はすべて削除されます。続けますか？",
        kr: "한국 계좌로 전환하면 입력하신 일본 계좌 정보가 모두 지워집니다. 계속하시겠습니까?",
      },
    },
    addressKr: {
      postalCodeLabel: { jp: "郵便番号", kr: "우편번호" },
      postalCodeError: { jp: "郵便番号は5桁", kr: "우편번호는 5자리 숫자" },
      postalCodePlaceholder: { jp: "住所検索から入力", kr: "주소 검색으로 입력" },
      postalHint: { jp: "例: 06236", kr: "예: 06236" },
      searchButton: { jp: "住所検索", kr: "주소 검색" },
      searchLoading: { jp: "準備中…", kr: "준비 중…" },
      searchTitle: { jp: "住所検索", kr: "주소 검색" },
      searchClose: { jp: "閉じる", kr: "닫기" },
      searchRequired: {
        jp: "住所検索から住所を選択してください",
        kr: "주소 검색으로 주소를 선택해 주세요",
      },
      searchUnavailable: {
        jp: "住所検索を読み込めませんでした。お手数ですが直接ご入力ください。",
        kr: "주소 검색을 불러오지 못했습니다. 번거로우시겠지만 직접 입력해 주세요.",
      },
      addressLabel: { jp: "住所", kr: "주소" },
      addressPlaceholder: {
        jp: "住所検索から入力されます",
        kr: "주소 검색으로 채워집니다",
      },
      provinceLabel: { jp: "市・道", kr: "시/도" },
      provinceError: { jp: "市・道を選択してください", kr: "시/도를 선택해 주세요" },
      provincePlaceholder: { jp: "選択してください", kr: "선택해 주세요" },
      cityLabel: { jp: "市・郡・区", kr: "시·군·구" },
      cityError: { jp: "市・郡・区は必須", kr: "시·군·구는 필수" },
      cityPlaceholder: { jp: "江南区", kr: "강남구" },
      addressLine1Label: { jp: "道路名住所", kr: "도로명 주소" },
      addressLine1Error: { jp: "道路名住所は必須", kr: "도로명 주소는 필수" },
      addressLine1Placeholder: { jp: "テヘラン路123", kr: "테헤란로 123" },
      addressLine2Label: { jp: "詳細住所 (任意)", kr: "상세 주소 (선택)" },
      addressLine2Placeholder: { jp: "4階 401号", kr: "4층 401호" },
    },
    bankKr: {
      searchPlaceholder: { jp: "銀行名 / 3桁コード", kr: "은행명 / 3자리 코드" },
      bankLabel: { jp: "銀行", kr: "은행" },
      bankError: { jp: "銀行を選択してください", kr: "은행을 선택해 주세요" },
      accountNumberLabel: { jp: "口座番号", kr: "계좌번호" },
      accountNumberError: {
        jp: "口座番号は数字とハイフンのみ",
        kr: "계좌번호는 숫자와 하이픈만 입력해 주세요",
      },
      accountNumberPlaceholder: { jp: "110-123-456789", kr: "110-123-456789" },
      accountHolderLabel: { jp: "口座名義", kr: "예금주명" },
      accountHolderError: { jp: "口座名義を入力してください", kr: "예금주명을 입력해 주세요" },
      accountHolderPlaceholder: { jp: "ホン・ギルドン", kr: "홍길동" },
    },
    bank: {
      searchTrigger: { jp: "銀行を検索", kr: "은행 검색" },
      closeAriaLabel: { jp: "閉じる", kr: "닫기" },
      searchPlaceholder: { jp: "銀行名 / 4桁コード", kr: "은행명 / 4자리 코드" },
      empty: { jp: "該当する銀行がありません", kr: "해당하는 은행이 없습니다" },
    },
  },
  application: {
    stageLabel: {
      APPLIED: { jp: "応募済", kr: "응모 완료" },
      APPROVED: { jp: "承認", kr: "승인" },
      SHIPPED: { jp: "発送中", kr: "배송 중" },
      AWAITING_RECEIPT: { jp: "受領確認待ち", kr: "수령 확인 대기" },
      POSTING: { jp: "投稿期間", kr: "게시 기간" },
      POSTED: { jp: "投稿完了", kr: "게시 완료" },
      POST_REJECTED: { jp: "投稿差し戻し", kr: "게시 반려" },
      INSIGHT_DUE: { jp: "インサイト提出", kr: "인사이트 제출" },
      REVIEWING: { jp: "確認中", kr: "검수 중" },
      COMPLETED: { jp: "精算待ち", kr: "정산 대기" },
      SETTLED: { jp: "キャンペーン終了", kr: "캠페인 종료" },
      REJECTED: { jp: "未選定", kr: "미선정" },
      CANCELLED: { jp: "キャンセル", kr: "취소" },
      AWAITING_ORDER: { jp: "注文待ち", kr: "주문 대기" },
      AWAITING_REVIEW: { jp: "レビュー待ち", kr: "리뷰 대기" },
      REVIEW_REJECTED: { jp: "レビュー差し戻し", kr: "리뷰 반려" },
      AWAITING_SURVEY: { jp: "アンケート待ち", kr: "앙케이트 대기" },
    },
    dateFormat: {
      monthSuffix: { jp: "月", kr: "월" },
      daySuffix: { jp: "日", kr: "일" },
    },
    publishWindow: {
      periodLabel: { jp: "投稿期間", kr: "게시 기간" }, // new
      rangeSeparator: { jp: "〜", kr: "~" }, // new
      beforeSuffix: { jp: "から提出できます", kr: "부터 제출할 수 있습니다" }, // new
      untilSuffix: { jp: "までに投稿してください", kr: "까지 게시해주세요" }, // new
      afterNotice: {
        jp: "投稿期間が終了しました。遅れても提出をお願いします。",
        kr: "게시 기간이 종료되었습니다. 늦었지만 제출해주세요.",
      }, // new
      applyConfirmMiddle: { jp: "の間に投稿します", kr: " 사이에 게시합니다" }, // new
    },
    card: {
      actionAwaitingReceipt: { jp: "受領を確認", kr: "수령 확인" },
      actionPosting: { jp: "投稿URLを提出", kr: "게시 URL 제출" },
      actionInsightDue: { jp: "インサイトを提出", kr: "인사이트 제출" },
      transferSuffix: { jp: "振込", kr: "입금" },
    },
    stepper: {
      step1: { jp: "応募", kr: "응모" },
      step2: { jp: "承認", kr: "승인" },
      step3: { jp: "発送", kr: "발송" },
      step4: { jp: "受取", kr: "수령" },
      step5: { jp: "投稿", kr: "게시" },
      step6: { jp: "確認", kr: "검수" },
      step7: { jp: "精算待ち", kr: "정산 대기" },
      step8: { jp: "キャンペーン終了", kr: "캠페인 종료" },
      simpleReview: {
        step1: { jp: "応募", kr: "응모" },
        step2: { jp: "承認", kr: "승인" },
        step3: { jp: "発送", kr: "발송" },
        step4: { jp: "受領確認", kr: "수령확인" },
        step5: { jp: "レビュー提出", kr: "리뷰 제출" },
        step6: { jp: "確認", kr: "검수" },
        step7: { jp: "精算待ち", kr: "정산 대기" },
        step8: { jp: "キャンペーン終了", kr: "캠페인 종료" },
      },
      // new — 앙케이트 캠페인은 검수가 없어 7스텝이다.
      survey: {
        step1: { jp: "応募", kr: "응모" },
        step2: { jp: "承認", kr: "승인" },
        step3: { jp: "発送", kr: "발송" },
        step4: { jp: "受領確認", kr: "수령확인" },
        step5: { jp: "アンケート回答", kr: "앙케이트 작성" },
        step6: { jp: "精算待ち", kr: "정산 대기" },
        step7: { jp: "キャンペーン終了", kr: "캠페인 종료" },
      },
    },
    filters: {
      statusApplied: { jp: "応募", kr: "응모" },
      statusRejected: { jp: "未選定", kr: "미선정" },
      statusInProgress: { jp: "進行中", kr: "진행 중" },
      statusEnded: { jp: "終了", kr: "종료" },
      statusCancelled: { jp: "キャンセル", kr: "취소" },
      categoryChipPrefix: { jp: "カテゴリ", kr: "카테고리" },
      categoryChipEmpty: { jp: "+ カテゴリ", kr: "+ 카테고리" },
      statusChipPrefix: { jp: "状態", kr: "상태" },
      statusChipEmpty: { jp: "+ 状態", kr: "+ 상태" },
      popoverStatusTitle: { jp: "状態を選択", kr: "상태 선택" },
      popoverCategoryTitle: { jp: "カテゴリを選択（複数可）", kr: "카테고리 선택 (복수 가능)" },
      popoverClose: { jp: "閉じる", kr: "닫기" },
    },
    cancelConfirm: {
      title: { jp: "【ご注意】 応募の取り消し確認", kr: "[주의] 응모 취소 확인" },
      body: {
        // — 취소 자체는 되돌릴 수 없지만, 모집이 남아 있으면 다시 응모할 수 있다
        jp: "取り消した応募を元に戻すことはできません。募集が続いていれば再度応募できますが、その間に締め切られた場合は参加できません。本当に取り消しますか？", // new
        kr: "취소한 응모는 되돌릴 수 없습니다. 모집이 남아 있으면 다시 응모할 수 있지만, 그 사이 마감되면 참여하실 수 없습니다. 정말 취소하시겠습니까?", // new
      },
      submitting: { jp: "処理中…", kr: "처리 중…" },
      confirm: { jp: "はい", kr: "예" },
      cancel: { jp: "いいえ", kr: "아니오" },
    },
    receiptConfirm: {
      title: { jp: "受領を確認しますか？", kr: "수령을 확인하시겠습니까?" },
      bodyPrefix: {
        jp: "受領を確認すると、今から投稿期間（",
        kr: "수령을 확인하시면 지금부터 게시 기간(",
      },
      bodySuffix: {
        jp: "日）が始まります。",
        kr: "일)이 시작됩니다.",
      },
      warn: { jp: "この操作は取り消せません。", kr: "이 작업은 취소할 수 없습니다." },
      cancel: { jp: "キャンセル", kr: "취소" },
      submitting: { jp: "送信中…", kr: "전송 중…" },
      confirm: { jp: "受領を確認する", kr: "수령 확인" },
    },
    attachmentUpload: {
      unsupportedPrefix: { jp: "対応していない形式: ", kr: "지원하지 않는 형식: " },
      oversizedPrefix: {
        jp: "サイズ上限を超えるファイル: ",
        kr: "용량 상한을 초과하는 파일: ",
      },
      maxFilesPrefix: { jp: "最大", kr: "최대 " },
      maxFilesSuffix: { jp: "枚まで添付できます", kr: "장까지 첨부할 수 있습니다" },
      genericError: {
        jp: "アップロード中にエラーが発生しました",
        kr: "업로드 중 오류가 발생했습니다",
      },
      dropzoneMain: {
        jp: "クリックまたはドラッグして画像を追加",
        kr: "클릭 또는 드래그하여 이미지 추가",
      },
      uploading: { jp: "アップロード中…", kr: "업로드 중…" },
      limitReached: {
        jp: "添付枚数が上限に達しました",
        kr: "첨부 매수가 상한에 도달했습니다",
      },
      unitSuffix: { jp: "枚", kr: "장" },
      removeAriaLabel: { jp: "削除", kr: "삭제" },
      hintPrefix: { jp: "PNG / JPEG / WebP · 最大", kr: "PNG / JPEG / WebP · 최대 " },
      hintSuffix: { jp: "枚 · 5MB以下", kr: "장 · 5MB 이하" },
    },
    postVideo: {
      title: { jp: "動画・写真ファイル", kr: "동영상·사진 파일" }, // new
      hintPrefix: {
        jp: "MP4 / MOV / PNG / JPEG / WebP · 最大",
        kr: "MP4 / MOV / PNG / JPEG / WebP · 최대 ",
      }, // new
      hintMiddle: { jp: "本 · 1本あたり", kr: "개 · 파일당 " },
      hintSuffix: { jp: "MB以下", kr: "MB 이하" },
      dropzoneMain: {
        jp: "クリックまたはドラッグして動画・写真を追加",
        kr: "클릭 또는 드래그하여 동영상·사진 추가",
      }, // new
    },
    metaAdCode: {
      label: { jp: "META広告コード", kr: "META 광고코드" },
      placeholder: {
        jp: "発行された広告コードを貼り付け",
        kr: "발급받은 광고코드를 붙여넣기",
      },
      hint: {
        jp: "Instagramアプリ → 投稿 → 右上メニュー → 「パートナーシップ広告コード」から取得できます。",
        kr: "Instagram 앱 → 게시물 → 우측 상단 메뉴 → '파트너십 광고 코드'에서 받을 수 있습니다.",
      },
    },
    orderForm: {
      orderNumberPlaceholder: {
        jp: "注文番号を入力",
        kr: "주문번호를 입력해 주세요",
      },
      orderNumberRequired: {
        jp: "注文番号を入力してください",
        kr: "주문번호를 입력해 주세요",
      },
      receiptsRequired: {
        jp: "注文明細のスクリーンショットを1枚以上ご提出ください",
        kr: "주문 명세서 스크린샷을 1장 이상 제출해 주세요",
      },
      actualPaymentPlaceholder: {
        // new
        jp: "例）2480",
        kr: "예) 2480",
      },
      actualPaymentRequired: {
        // new
        jp: "実際のお支払い金額を入力してください",
        kr: "실제 결제 금액을 입력해 주세요",
      },
      submitting: { jp: "送信中…", kr: "전송 중…" },
      deadlineDaysPrefix: {
        jp: "注文期限まであと ",
        kr: "주문 기한까지 ",
      },
      deadlineDaysSuffix: {
        jp: " 日です",
        kr: "일 남았습니다",
      },
      deadlineToday: {
        jp: "本日が注文期限です",
        kr: "오늘이 주문 기한입니다",
      },
      deadlinePassed: {
        jp: "注文期限を過ぎています。ご応募が取り消される場合があります",
        kr: "주문 기한이 지났습니다. 응모가 취소될 수 있습니다",
      },
    },
    reviewForm: {
      urlPlaceholder: { jp: "https://…", kr: "https://…" },
      urlInvalid: {
        jp: "有効なURLを入力してください",
        kr: "올바른 URL을 입력해 주세요",
      },
      screenshotsRequiredPrefix: {
        // — 필수 매수가 채널 수에 따라 2~4장 가변
        jp: "レビューのスクリーンショットを",
        kr: "리뷰 스크린샷을 ",
      },
      screenshotsRequiredSuffix: {
        jp: "枚以上ご提出ください",
        kr: "장 이상 제출해 주세요",
      },
      submitting: { jp: "送信中…", kr: "전송 중…" },
      deadlinePassed: { jp: "投稿期限を過ぎています", kr: "게시 기한이 지났습니다" },
      channelUrlLabelSuffix: { jp: "レビューURL", kr: "리뷰 URL" },
      channelUrlPlaceholder: { jp: "https://…", kr: "https://…" },
      channelUrlRequired: {
        jp: "各チャンネルのレビューURLをご入力ください",
        kr: "각 채널의 리뷰 URL을 입력해 주세요",
      },
    },
    insightForm: {
      metricInvalid: { jp: "数字を入力", kr: "숫자를 입력해 주세요" },
      metricLikes: { jp: "いいね数", kr: "좋아요 수" },
      metricComments: { jp: "コメント数", kr: "댓글 수" },
      metricShares: { jp: "シェア数", kr: "공유 수" },
      metricReposts: { jp: "リポスト数", kr: "리포스트 수" },
      metricSaves: { jp: "保存数", kr: "저장 수" },
      metricViews: { jp: "閲覧数", kr: "조회 수" },
      metricReach: { jp: "リーチ数", kr: "도달 수" },
      unsupportedFilePrefix: { jp: "対応していない形式: ", kr: "지원하지 않는 형식: " },
      oversizedFilePrefix: { jp: "5MB を超えるファイル: ", kr: "5MB를 초과하는 파일: " },
      uploadFailedPrefix: { jp: "アップロード失敗: ", kr: "업로드 실패: " },
      maxFilesPrefix: { jp: "最大", kr: "최대 " },
      maxFilesSuffix: { jp: "枚まで添付できます", kr: "장까지 첨부할 수 있습니다" },
      uploadGenericError: {
        jp: "アップロード中にエラーが発生しました",
        kr: "업로드 중 오류가 발생했습니다",
      },
      guidance: {
        jp: "投稿のインサイトをご提出ください。",
        kr: "게시물의 인사이트를 제출해 주세요.",
      },
      dueLabelPrefix: { jp: "インサイト提出日: ", kr: "인사이트 제출일: " },
      reachHint: {
        jp: "表示されない項目につきましては、「0」とご入力いただきますようお願いいたします。",
        kr: "표시되지 않는 항목에 대해서는 「0」으로 입력해 주세요.",
      },
      screenshotTitle: { jp: "インサイトのスクリーンショット", kr: "인사이트 스크린샷" },
      screenshotHintPrefix: { jp: "PNG / JPEG / WebP · 最大", kr: "PNG / JPEG / WebP · 최대 " },
      screenshotHintSuffix: { jp: "枚 · 5MB以下", kr: "장 · 5MB 이하" },
      uploading: { jp: "アップロード中…", kr: "업로드 중…" },
      limitReached: { jp: "添付枚数が上限に達しました", kr: "첨부 매수가 상한에 도달했습니다" },
      dropzoneMain: {
        jp: "クリックまたはドラッグして画像を追加",
        kr: "클릭 또는 드래그하여 이미지 추가",
      },
      unitSuffix: { jp: "枚", kr: "장" },
      removeAriaLabel: { jp: "削除", kr: "삭제" },
      submitting: { jp: "送信中…", kr: "전송 중…" },
      submit: { jp: "インサイトを提出", kr: "인사이트 제출" },
      nextStep: { jp: "次へ", kr: "다음" }, // — 서브타입 퍼널 이동
      prevStep: { jp: "戻る", kr: "이전" },
    },
    surveyForm: {
      requiredMissing: { jp: "この質問は必須です", kr: "필수 항목입니다" }, // new
      unknownOption: { jp: "選択肢から選び直してください", kr: "제시된 선택지 중에서 다시 선택해 주세요" }, // new
      outOfRange: { jp: "選択した段階が範囲外です", kr: "선택한 단계가 범위를 벗어났습니다" }, // new
      wrongShape: { jp: "回答の形式が正しくありません", kr: "답변 형식이 올바르지 않습니다" }, // new
    },
    postForm: {
      urlInvalid: { jp: "有効なURLを入力してください", kr: "올바른 URL을 입력해 주세요" },
      labelSuffix: { jp: "投稿URL", kr: "게시 URL" },
      submitting: { jp: "送信中…", kr: "전송 중…" },
      update: { jp: "投稿URLを更新", kr: "게시 URL 업데이트" },
      submit: { jp: "投稿URLを提出", kr: "게시 URL 제출" },
      prHint: {
        jp: "⚠ 投稿の冒頭に「#PR」または「ブランドから提供」と表記してください。",
        kr: "⚠ 게시물 처음에 #PR을 반드시 기재해 주세요",
      },
      deadlineLabelPrefix: { jp: "投稿締切日: ", kr: "게시 마감일: " },
    },
    crossPost: {
      // — 응모하지 않은 플랫폼에 함께 공유한 기록(선택 입력)
      title: {
        jp: "他のプラットフォームにも共有しましたか？（任意）",
        kr: "다른 플랫폼에도 공유하셨나요? (선택)",
      },
      hint: {
        jp: "ご提出いただいた内容は、次回のキャンペーン選考時に優遇いたします。",
        kr: "제출해 주신 실적은 다음 캠페인 선정 시 우대됩니다.",
      },
      platformPlaceholder: { jp: "選択", kr: "선택" },
      platformOther: { jp: "その他", kr: "기타" },
      platformRequired: {
        jp: "プラットフォームを選択してください",
        kr: "플랫폼을 선택해 주세요",
      },
      namePlaceholder: { jp: "サービス名", kr: "서비스명" },
      nameRequired: {
        jp: "プラットフォーム名を入力してください",
        kr: "플랫폼 이름을 입력해 주세요",
      },
      add: { jp: "＋ 共有先を追加", kr: "＋ 공유처 추가" },
      removeAriaLabel: { jp: "削除", kr: "삭제" },
    },
    simpleReviewForm: {
      urlInvalid: { jp: "有効なURLを入力してください", kr: "올바른 URL을 입력해 주세요" },
      labelSuffix: { jp: "レビューURL", kr: "리뷰 URL" },
      // — 상품이 여러 개인 안건에서 리뷰 URL 을 여러 개 제출할 때 쓴다
      addUrl: { jp: "＋ URLを追加", kr: "＋ URL 추가" }, // new
      removeUrlAriaLabel: { jp: "削除", kr: "삭제" }, // new
      urlDuplicate: {
        // new
        jp: "同じURLが重複しています",
        kr: "같은 URL이 중복되었습니다",
      },
      screenshotsLabelSuffix: {
        //— 단순리뷰는 리뷰 대신 즐겨찾기(お気に入り) 등록 스크린샷 제출
        jp: "お気に入り登録のスクリーンショット提出",
        kr: "즐겨찾기 등록 스크린샷 제출",
      },
      screenshotsRequired: {
        jp: "レビューのスクリーンショットを1枚以上ご提出ください",
        kr: "리뷰 스크린샷을 1장 이상 제출해 주세요",
      },
      submitting: { jp: "送信中…", kr: "전송 중…" },
      update: { jp: "レビューURLを更新", kr: "리뷰 URL 업데이트" },
      submit: { jp: "レビューURLを提出", kr: "리뷰 URL 제출" },
      deadlineLabelPrefix: { jp: "レビュー締切日: ", kr: "리뷰 마감일: " },
    },
    stage: {
      awaitingOrder: {
        heading: { jp: "ご注文をお願いいたします", kr: "주문을 진행해 주세요" },
        description: {
          jp: "商品をご購入後、注文番号と注文明細のスクリーンショットをご提出ください",
          kr: "상품 구매 후 주문번호와 주문 명세서 스크린샷을 제출해 주세요",
        },
        orderNumberLabel: { jp: "注文番号", kr: "주문번호" },
        actualPaymentLabel: {
          // new
          jp: "実際のお支払い金額 (円)",
          kr: "실제 결제 금액 (엔)",
        },
        actualPaymentHint: {
          // new
          jp: "クーポン・ポイントを除いた、実際にお支払い(ご負担)いただいた最終決済金額をご入力ください。(領収書の実支払金額と一致する必要があります)",
          kr: "쿠폰 및 포인트를 제외하고, 실제로 결제(지출)하신 최종 결제 금액을 입력해 주세요. (영수증의 실결제 금액과 일치해야 합니다)",
        },
        receiptsLabel: {
          jp: "注文明細のスクリーンショット (1枚以上)",
          kr: "주문 명세서 스크린샷 (1장 이상)",
        },
        submit: { jp: "提出する", kr: "제출" },
      },
      // new — 앙케이트 캠페인 전용 단계.
      awaitingSurvey: {
        heading: { jp: "アンケートのご回答をお願いいたします", kr: "앙케이트를 작성해 주세요" },
        description: {
          jp: "商品をお試しのうえ、アンケートにご回答ください。回答のご提出をもって参加完了となります",
          kr: "상품을 사용해 보신 뒤 앙케이트를 작성해 주세요. 제출하면 참여가 완료됩니다",
        },
        deadline: { jp: "回答期限", kr: "작성 기한" },
        deadlinePassed: {
          jp: "回答期限を過ぎたため、提出できません",
          kr: "작성 기한이 지나 제출할 수 없습니다",
        },
        submit: { jp: "提出する", kr: "제출" },
      },
      awaitingReview: {
        heading: { jp: "レビューの投稿をお願いいたします", kr: "리뷰를 제출해 주세요" },
        description: {
          jp: "各プラットフォームでレビューを投稿後、URLとスクリーンショットをご提出ください",
          kr: "각 플랫폼에 리뷰를 게시한 뒤 URL과 스크린샷을 제출해 주세요",
        },
        submitItemsTitle: { jp: "提出項目", kr: "제출 항목" }, // — 가구매 전용 제출 항목 안내
        submitItemsQoo10: {
          jp: "：お気に入り登録・レビューのスクリーンショット",
          kr: " : 좋아요, 리뷰 스크린샷",
        },
        submitItemsLips: {
          jp: "：お気に入り登録のスクリーンショット・レビューURL",
          kr: " : 좋아요 스크린샷, 리뷰 URL",
        },
        submitItemsCosme: {
          jp: "：お気に入り登録のスクリーンショット・レビューURL",
          kr: " : 좋아요 스크린샷, 리뷰 URL",
        },
        urlLabel: { jp: "レビューURL", kr: "리뷰 URL" },
        screenshotsLabelPrefix: {
          // — 필수 매수 가변 표기 (Qoo10 2장 + 채널당 1장)
          jp: "レビューのスクリーンショット (",
          kr: "리뷰 스크린샷 제출 (",
        },
        screenshotsLabelSuffix: {
          jp: "枚以上)",
          kr: "장 이상)",
        },
        deadlineDaysPrefix: { jp: "投稿期限まであと", kr: "리뷰 마감까지 " },
        deadlineDaysSuffix: { jp: "日", kr: "일" },
        submit: { jp: "提出する", kr: "제출" },
      },
      reviewPending: {
        description: {
          jp: "ただいまご提出いただいたレビューを確認しております。",
          kr: "제출한 리뷰를 검토 중입니다",
        },
      },
      reviewRejected: {
        heading: {
          jp: "レビューの再提出をお願いいたします",
          kr: "리뷰 재제출이 필요합니다",
        },
        reasonLabel: { jp: "修正の理由", kr: "반려 사유" },
        description: {
          jp: "ガイドラインに沿ってレビューを修正し、URLとスクリーンショットを再度ご提出ください",
          kr: "가이드라인에 맞게 리뷰를 수정한 뒤 URL과 스크린샷을 다시 제출해 주세요",
        },
      },
    },
  },
  pages: {
    apply: {
      confirmPr: {
        jp: "投稿の冒頭に「#PR」または「ブランドから提供」と表記します",
        kr: "게시물 처음에 「#PR」 또는 「브랜드에서 제공」 표기",
      },
      confirmNaturalReview: {
        // — 가구매 전용: PR 표기 없이 자연스러운 리뷰
        jp: "ハッシュタグやブランドアンバサダー等の表記はせず、自然なレビューとして投稿いたします。",
        kr: "해시태그나 브랜드 앰배서더 등의 표기 없이 자연스러운 리뷰로 게시합니다",
      },
      confirmDeadlinePrefix: { jp: "受取後", kr: "수령 후 " },
      confirmDeadlineSuffix: { jp: "日以内に投稿します", kr: "일 이내에 게시" },
      confirmInsights: {
        jp: "投稿7日後にインサイトを提出します",
        kr: "게시 후 7일 뒤 인사이트 제출",
      },
      confirmYakkiho: { jp: "薬事法の遵守", kr: "약기법 준수" },
      confirmGuideline: { jp: "ガイドラインを確認し、遵守します", kr: "가이드라인 확인·준수" },
      // new — LINE 으로 SNS 계정 ID 를 공유했는지 확인
      confirmLineSnsId: {
        jp: "LINEでSNSのIDを共有しました。",
        kr: "LINE으로 SNS 아이디를 공유했습니다.",
      },
      // new — 앙케이트 캠페인 응모 시 이미지 첨부
      attachmentsTitle: { jp: "画像の添付", kr: "이미지 첨부" },
      attachmentsHint: {
        jp: "キャンペーン本文に記載された内容の画像を添付してください。",
        kr: "캠페인 본문에 기재된 내용의 이미지를 첨부해 주세요.",
      },
      attachmentsRequired: {
        jp: "画像を1枚以上添付してください",
        kr: "이미지를 1장 이상 첨부해 주세요",
      },
      snsFollower: { jp: "フォロワー", kr: "팔로워" },
      snsSubscriber: { jp: "登録者", kr: "구독자" },
      instagramFeed: { jp: "フィード", kr: "피드" },
      instagramReels: { jp: "リール", kr: "릴스" },
      errorFallback: { jp: "応募に失敗しました", kr: "응모에 실패했습니다" },
      loading: { jp: "読み込み中…", kr: "불러오는 중…" },
      notFound: { jp: "キャンペーンが見つかりません", kr: "캠페인을 찾을 수 없습니다" },
      title: { jp: "応募確認", kr: "응모 확인" },
      snsSectionTitle: { jp: "応募に使用するSNSを選択", kr: "응모에 사용할 SNS 선택" },
      fakePurchaseSectionTitle: { jp: "応募内容", kr: "응모 내용" },
      noQualifying: {
        jp: "応募条件を満たすSNSアカウントがありません",
        kr: "응모 조건을 충족하는 SNS 계정이 없습니다",
      },
      requiredBadge: { jp: "必須", kr: "필수" },
      fullTag: { jp: "募集終了", kr: "모집 완료" },
      requiredNotQualifiedPrefix: {
        jp: "このキャンペーンは ",
        kr: "이 캠페인은 ",
      },
      requiredNotQualifiedSuffix: {
        jp: " の応募が必須ですが、応募条件を満たすアカウントがありません",
        kr: " 응모가 필수이지만 자격 조건을 만족하는 계정이 없습니다",
      },
      alreadyAppliedNotice: {
        // — 진행 중인 응모가 있으면 같은 캠페인에 또 넣을 수 없다
        jp: "この案件はすでに応募中です", // new
        kr: "이미 응모 중인 캠페인입니다", // new
      },
      condPrefix: { jp: "応募条件: ", kr: "응모 조건: " },
      followerMinSuffix: { jp: "人以上", kr: "명 이상" },
      noLimit: { jp: "制限なし", kr: "제한 없음" },
      currentPrefix: { jp: " ・ 現在 ", kr: " · 현재 " }, // new
      currentSuffix: { jp: "人", kr: "명" }, // new
      notRegistered: { jp: "（アカウント未登録）", kr: " (계정 미등록)" },
      instagramPostTypeTitle: { jp: "Instagram 投稿タイプ", kr: "Instagram 게시 유형" },
      selectPostType: { jp: "投稿タイプを選択してください", kr: "게시 유형을 선택해 주세요" },
      productOptionsTitle: { jp: "商品オプション", kr: "제품 옵션" }, // new
      selectProductOption: {
        jp: "オプションを選択してください",
        kr: "옵션을 선택해 주세요",
      }, // new
      multipleChoice: { jp: "複数選択", kr: "복수 선택" }, // new
      qualified: { jp: "条件達成", kr: "충족" }, // new
      campaignLabel: { jp: "応募キャンペーン", kr: "응모 캠페인" }, // new
      productOptionsDesc: {
        jp: "受け取りたいオプションを選んでください",
        kr: "받고 싶은 옵션을 골라주세요",
      }, // new
      addressSectionDesc: {
        jp: "この住所に商品が届きます",
        kr: "이 주소로 상품이 배송됩니다",
      }, // new
      confirmSectionDesc: {
        jp: "すべて確認のうえ応募してください",
        kr: "모두 확인한 뒤 응모해 주세요",
      }, // new
      confirmSurveySincere: {
        jp: "アンケートに誠実に回答いたします",
        kr: "앙케이트에 성실히 답변하겠습니다",
      }, // new
      confirmKeepPublic: {
        jp: "投稿後、最低6か月間は投稿を削除・非公開にせず、公開状態を維持します。",
        kr: "투고후, 최소 6개월은 삭제,비공개를 하지않고 공개상태로 유지하겠습니다",
      }, // new
      freeParticipation: {
        jp: "報酬なし・商品提供のみでの参加を希望します",
        kr: "보수 없이 제품 제공만으로 무상 참여를 희망합니다",
      }, // new
      freeParticipationDesc: {
        jp: "※ 任意です。チェックすると報酬は¥0で確定し、選考で優遇される場合があります。",
        kr: "※ 선택 사항입니다. 체크하면 보수가 ¥0으로 확정되며 선정에서 우대될 수 있습니다.",
      }, // new
      addressTitle: { jp: "お届け先住所", kr: "배송지 주소" },
      confirmAddress: { jp: "この住所で受け取ります", kr: "이 주소로 수령합니다" },
      editAddress: { jp: "住所を修正する", kr: "주소 수정" },
      addressNotice: {
        jp: "上記の内容に変更がある場合は、マイページで更新のうえ、再度ご応募ください。",
        kr: "위 내용에 변경이 있는 경우 마이페이지에서 업데이트한 뒤 다시 응모해 주세요.",
      },
      addressCaution: {
        jp: "※住所の転送手続きを行う場合、転送費用をご負担いただくことがございますので、あらかじめご了承ください。",
        kr: "※주소 전송 절차를 진행하실 경우 전송 비용을 부담하실 수 있으니 미리 양해 부탁드립니다.",
      },
      addressMissing: {
        jp: "お届け先住所が未登録です。",
        kr: "배송지 주소가 등록되어 있지 않습니다.",
      },
      registerAddress: { jp: "住所を登録する", kr: "주소 등록" },
      confirmSectionTitle: { jp: "応募にあたっての再確認", kr: "응모 전 재확인" },
      ctaClosed: { jp: "募集終了", kr: "모집 종료" },
      ctaFull: { jp: "募集終了", kr: "모집 완료" },
      ctaSubmitting: { jp: "送信中…", kr: "전송 중…" },
      ctaSubmit: { jp: "応募を送信", kr: "응모 제출" },
    },
    signup: {
      bank: {
        branchNameRequired: { jp: "支店名は必須", kr: "지점명은 필수" },
        branchCodeInvalid: { jp: "支店コードは3桁", kr: "지점 코드는 3자리" },
        accountNumberInvalid: { jp: "口座番号は7桁", kr: "계좌번호는 7자리" },
        kanaInvalid: { jp: "カナで入力してください", kr: "가타카나로 입력해 주세요" },
        bankRequired: { jp: "銀行を選択してください", kr: "은행을 선택해 주세요" },
        reviewInputs: { jp: "入力内容を再度ご確認ください", kr: "입력 내용을 다시 확인해 주세요" },
        signupFailed: {
          jp: "会員登録に失敗しました。しばらくしてから再度お試しください。",
          kr: "가입에 실패했습니다. 잠시 후 다시 시도해 주세요.",
        },
        heading: { jp: "振込先口座", kr: "입금 계좌" },
        bankLabel: { jp: "銀行", kr: "은행" },
        branchNameLabel: { jp: "支店名", kr: "지점명" },
        branchNamePlaceholder: { jp: "渋谷支店", kr: "시부야 지점" },
        branchCodeLabel: { jp: "支店コード (3桁)", kr: "지점 코드 (3자리)" },
        accountNumberLabel: { jp: "口座番号 (7桁)", kr: "계좌번호 (7자리)" },
        accountHolderLabel: { jp: "口座名義 (カナ)", kr: "예금주명 (가타카나)" },
        kanaHint: { jp: "例: ヤマダ ハナコ", kr: "예: ヤマダ ハナコ" },
        invoiceNumberLabel: { jp: "適格請求書登録番号 (任意)", kr: "적격청구서 등록번호 (선택)" },
        invoiceNumberHint: { jp: "例: T1234567890123", kr: "예: T1234567890123" },
        invoiceNumberInvalid: {
          jp: "T + 13桁の数字で入力してください",
          kr: "T + 13자리 숫자로 입력해 주세요",
        },
        submit: { jp: "登録完了", kr: "가입 완료" },
      },
      profile: {
        nameRequired: { jp: "お名前は必須", kr: "이름은 필수" },
        kanaInvalid: { jp: "カナで入力してください", kr: "가타카나로 입력해 주세요" },
        phoneInvalid: { jp: "電話番号は10~15桁", kr: "전화번호는 10~15자리" },
        birthDateInvalid: { jp: "生年月日を入力してください", kr: "생년월일을 입력해 주세요" },
        genderRequired: { jp: "性別を選択してください", kr: "성별을 선택해 주세요" }, // new
        heading: { jp: "プロフィール", kr: "프로필" },
        nameLabel: { jp: "お名前", kr: "이름" },
        nameKanaLabel: { jp: "お名前 (カナ)", kr: "이름 (가타카나)" },
        kanaHint: { jp: "例: ヤマダ ハナコ", kr: "예: ヤマダ ハナコ" },
        phoneLabel: { jp: "電話番号", kr: "전화번호" },
        phonePlaceholder: { jp: "09012345678", kr: "09012345678" },
        birthDateLabel: { jp: "生年月日", kr: "생년월일" },
      },
      sns: {
        atLeastOne: {
          jp: "1つ以上のSNSアカウントを追加してください",
          kr: "1개 이상의 SNS 계정을 추가해 주세요",
        },
        handleRequired: { jp: "ハンドルを入力してください", kr: "핸들을 입력해 주세요" },
        handleUrl: {
          jp: "URLではなくID（ユーザー名）のみ入力してください",
          kr: "URL이 아니라 ID(사용자명)만 입력해 주세요",
        },
        handleTooLong: {
          jp: "IDは64文字以内で入力してください",
          kr: "ID는 64자 이내로 입력해 주세요",
        },
        followerCountInvalid: { jp: "フォロワー数は数字のみ", kr: "팔로워 수는 숫자만" },
        heading: { jp: "SNSアカウント", kr: "SNS 계정" },
        hint: {
          jp: "登録するSNSを選択して情報を入力 (1つ以上必須)",
          kr: "등록할 SNS를 선택하고 정보를 입력해 주세요 (1개 이상 필수)",
        },
      },
      account: {
        emailInvalid: {
          jp: "正しいメールアドレスを入力してください",
          kr: "올바른 이메일 주소를 입력해 주세요",
        },
        heading: { jp: "メールアドレス", kr: "이메일 주소" },
        hint: {
          jp: "LINEでのご連絡が届かない場合に備えて、メールアドレスをご登録ください。",
          kr: "LINE으로 연락이 닿지 않을 경우를 대비해 이메일 주소를 등록해 주세요.",
        },
        emailLabel: { jp: "メールアドレス", kr: "이메일 주소" },
      },
      terms: {
        agreeAllRequired: {
          jp: "全ての利用規約に同意してください",
          kr: "모든 이용약관에 동의해 주세요",
        },
        heading: { jp: "利用規約への同意", kr: "이용약관 동의" },
      },
      lineSignup: {
        linking: { jp: "LINEアカウントを連携中…", kr: "LINE 계정을 연동 중…" },
      },
    },
    applications: {
      list: {
        title: { jp: "応募履歴", kr: "응모 내역" },
        loading: { jp: "読み込み中…", kr: "불러오는 중…" },
        loadError: { jp: "読み込みに失敗しました", kr: "불러오지 못했습니다" },
        empty: { jp: "まだ応募していません", kr: "아직 응모하지 않았습니다" },
        findCampaign: { jp: "キャンペーンを探す", kr: "캠페인 찾기" },
        filteredEmpty: { jp: "該当する応募がありません", kr: "해당하는 응모가 없습니다" },
      },
      detail: {
        loading: { jp: "読み込み中…", kr: "불러오는 중…" },
        loadError: { jp: "読み込みに失敗しました", kr: "불러오지 못했습니다" },
        msgApplied: { jp: "承認をお待ちください。", kr: "승인을 기다려 주세요." },
        msgApproved: { jp: "JSUREで発送準備中です。", kr: "JSURE에서 발송 준비 중입니다." },
        productOptions: { jp: "選択オプション", kr: "선택 옵션" }, // new
        // new — 응모 상세에서 캠페인 상세로 이동
        viewCampaign: { jp: "キャンペーン詳細を見る", kr: "캠페인 상세 보기" },
        trackingCarrier: { jp: "配送業者", kr: "배송업체" },
        trackingNumber: { jp: "運送番号", kr: "운송장 번호" },
        // new — 송장 없이 선발송된 건
        trackingPending: {
          jp: "配送情報を確認中（送り状番号は追ってご案内します）",
          kr: "배송 정보 확인 중 (송장 번호 준비 중)",
        },
        msgShipped: { jp: "配送状況を確認しています。", kr: "배송 상황을 확인하고 있습니다." },
        awaitingReceiptPrefix: {
          jp: "商品が届きましたか？受領を確認すると投稿期間（",
          kr: "상품이 도착했나요? 수령을 확인하시면 게시 기간(",
        },
        awaitingReceiptSuffix: { jp: "日）が始まります。", kr: "일)이 시작됩니다." },
        actionConfirmReceipt: { jp: "受領を確認する", kr: "수령 확인" },
        rejectBadge: { jp: "差し戻し", kr: "반려" },
        rejectUrlPrefix: { jp: "提出URL: ", kr: "제출 URL: " },
        adminComment: { jp: "管理者コメント", kr: "관리자 코멘트" },
        msgPosted: {
          jp: "投稿を確認しました。投稿から7日後にインサイトを提出してください。",
          kr: "게시물을 확인했습니다. 게시 후 7일 뒤에 인사이트를 제출해 주세요.",
        },
        msgReviewing: { jp: "確認中です。", kr: "브랜드가 검수 중입니다." },
        msgCompleted: {
          jp: "完了しました。報酬のお振込まで今しばらくお待ちください。\n報酬振込時期：インサイトご提出月の翌月末",
          kr: "완료되었습니다. 입금 예정을 기다려 주세요.",
        },
        thanksTitle: {
          jp: "キャンペーンにご参加いただきありがとうございました。",
          kr: "캠페인에 참여해 주셔서 감사합니다.",
        },
        labelReward: { jp: "報酬", kr: "보상" },
        yenSuffix: { jp: "円", kr: "엔" },
        labelPayer: { jp: "振込名", kr: "입금인" },
        companyName: { jp: "株式会社J-SURE", kr: "주식회사 J-SURE" },
        rejectPrefix: {
          jp: "ご希望に添えず申し訳ございません。また次のキャンペーンでお待ちしております！",
          kr: "미선정되었습니다. 기대에 부응하지 못해. 죄송합니다. 다음 캠페인에서 또 기다리고 있겠습니다!",
        },
        cancelledNotice: {
          jp: "キャンセル済", // new
          kr: "취소됨", // new
        },
        actionCancel: { jp: "応募をキャンセル", kr: "응모 취소" },
      },
    },
    campaignDetail: {
      loading: { jp: "読み込み中…", kr: "불러오는 중…" },
      loadError: { jp: "読み込みに失敗しました", kr: "불러오지 못했습니다" },
      instagramFeed: { jp: "フィード", kr: "피드" },
      instagramReels: { jp: "リール", kr: "릴스" },
      recruitLabel: { jp: "募集", kr: "모집" },
      publishLabel: { jp: "投稿期間", kr: "게시 기간" }, // new
      recruitCountSuffix: { jp: "名", kr: "명" },
      condLabel: { jp: "条件: ", kr: "조건: " },
      condFollower: { jp: "フォロワー数", kr: "팔로워 수" },
      condSubscriber: { jp: "登録者数", kr: "구독자 수" },
      noLimit: { jp: "制限なし", kr: "제한 없음" },
      sectionProduct: { jp: "商品", kr: "상품" },
      productLinkText: { jp: "商品ページを見る →", kr: "상품 페이지 보기 →" },
      productLinkNumberedPrefix: { jp: "商品ページを見る ", kr: "상품 페이지 보기 " }, // — URL 2개 이상일 때 번호 표기
      productLinkNumberedSuffix: { jp: " →", kr: " →" },
      sectionGuideline: { jp: "ガイドライン", kr: "가이드라인" },
      sectionCautions: { jp: "注意事項", kr: "주의사항" },
      viewApplications: { jp: "応募履歴を見る", kr: "응모 내역 보기" },
      ctaClosed: { jp: "募集終了", kr: "모집 종료" },
      ctaFull: { jp: "募集終了", kr: "모집 완료" },
      ctaApply: { jp: "応募する", kr: "응모하기" },
      cancelledNotice: {
        // — 본인이 승인 전에 취소한 건은 다시 응모할 수 있다
        jp: "キャンセル済みの案件です。もう一度応募できます", // new
        kr: "취소한 캠페인입니다. 다시 응모할 수 있습니다", // new
      },
      forceCancelledNotice: {
        // — 운영자가 취소한 건은 재응모 대상이 아니다
        jp: "運営によりキャンセルされた案件のため、再応募できません", // new
        kr: "운영자가 취소한 캠페인이라 다시 응모할 수 없습니다", // new
      },
      excludedNotice: {
        // — 참여 제외 캠페인에 선정된 이력이 있으면 SNS 와 무관하게 응모 불가
        jp: "参加除外に指定されたキャンペーンに当選済みのため、この案件には応募できません", // new
        kr: "참여 제외로 지정된 캠페인에 선정된 이력이 있어 이 캠페인에는 응모할 수 없습니다", // new
      },
    },
    me: {
      index: {
        title: { jp: "マイページ", kr: "마이페이지" },
        profile: { jp: "プロフィール", kr: "프로필" },
        snsAccounts: { jp: "SNSアカウント", kr: "SNS 계정" },
        snsCountSuffix: { jp: "件", kr: "개" },
        bank: { jp: "振込先口座", kr: "입금 계좌" },
        notRegistered: { jp: "未登録", kr: "미등록" },
        address: { jp: "配送先住所", kr: "배송지 주소" },
        login: { jp: "ログイン", kr: "로그인" },
        logout: { jp: "ログアウト", kr: "로그아웃" },
        terms: { jp: "利用規約", kr: "이용약관" },
        withdrawalEntry: { jp: "退会をご希望の方はこちら", kr: "회원 탈퇴를 원하시면 여기를 클릭해 주세요" }, // new
        withdrawalPending: { jp: "退会申請済み（承認待ち）", kr: "탈퇴 신청 완료 (승인 대기중)" }, // new
      },
      withdrawal: {
        title: { jp: "退会のお申し込み", kr: "회원 탈퇴 신청" }, // new
        loading: { jp: "読み込み中...", kr: "불러오는 중..." }, // new
        back: { jp: "マイページへ戻る", kr: "마이페이지로 돌아가기" }, // new
        noticeTitle: { jp: "お申し込みの前にご確認ください", kr: "탈퇴 전 유의사항" }, // new
        noticeApproval: { jp: "退会申請の後、運営（管理者）の確認・承認を経て退会が完了します。", kr: "탈퇴 신청 후 운영진(관리자) 확인 및 승인을 거쳐 최종 탈퇴가 완료됩니다." }, // new
        noticeRewards: { jp: "最終承認の時点で、保有中のリワード・ポイントはすべて消滅します。", kr: "최종 승인 시 보유하신 리워드·포인트는 모두 소멸합니다." }, // new
        noticeOngoing: { jp: "進行中のキャンペーンがある場合はお申し込みいただけません。", kr: "진행 중인 캠페인이 있는 경우 신청하실 수 없습니다." }, // new
        noticeAutoCancelPrefix: { jp: "審査中の応募 ", kr: "심사 중인 응모 " }, // new
        noticeAutoCancelSuffix: { jp: " 件は、お申し込みと同時に取り消されます。", kr: "건은 신청과 동시에 취소됩니다." }, // new
        blockedTitle: { jp: "退会のお申し込みができません", kr: "탈퇴 신청이 불가합니다" }, // new
        blockedDescription: { jp: "進行中のキャンペーンがあるため、退会のお申し込みができません。すべてのキャンペーンの完了・精算終了後にお申し込みください。", kr: "진행 중인 캠페인이 있어 탈퇴 신청이 불가합니다. 모든 캠페인 완료 및 정산 종료 후 신청해 주세요." }, // new
        blockedListTitle: { jp: "進行中のキャンペーン", kr: "진행 중인 캠페인" }, // new
        pendingTitle: { jp: "退会申請が完了しました", kr: "탈퇴 신청이 완료되었습니다" }, // new
        pendingDescription: { jp: "管理者の確認の後、最終的に処理されます。", kr: "관리자 확인 후 최종 처리됩니다." }, // new
        pendingRequestedAtLabel: { jp: "申請日時", kr: "신청 일시" }, // new
        rejectedTitle: { jp: "退会申請が差し戻されました", kr: "탈퇴 신청이 반려되었습니다" }, // new
        rejectedReasonLabel: { jp: "差し戻しの理由", kr: "반려 사유" }, // new
        rejectedRetry: { jp: "内容をご確認のうえ、改めてお申し込みいただけます。", kr: "내용을 확인하신 후 다시 신청하실 수 있습니다." }, // new
        reasonTitle: { jp: "退会の理由", kr: "탈퇴 사유" }, // new
        reasonRequiredMark: { jp: "必須", kr: "필수" }, // new
        reasonRequiredError: { jp: "退会の理由を選択してください", kr: "탈퇴 사유를 선택해 주세요" }, // new
        reasonNotEnoughCampaigns: { jp: "参加したいキャンペーンが少ないため", kr: "참여하고 싶은 캠페인이 부족해서" }, // new
        reasonGuidelineBurden: { jp: "キャンペーンのガイドライン・依頼事項が負担のため", kr: "캠페인 가이드라인/요청사항이 까다로워서" }, // new
        reasonRewardUnsatisfied: { jp: "提供される特典（報酬・原稿料・商品）に満足できないため", kr: "제공 혜택(보수/원고료/제품)이 만족스럽지 않아서" }, // new
        reasonUsingOtherPlatform: { jp: "他のプラットフォーム・代理店を主に利用するため", kr: "타 플랫폼/에이전시를 주로 이용하게 되어서" }, // new
        reasonSnsInactive: { jp: "SNS活動の休止、または個人的な事情", kr: "SNS 활동 중단 또는 개인 사정" }, // new
        reasonOther: { jp: "その他（自由記入）", kr: "기타 (직접 작성)" }, // new
        detailLabel: { jp: "詳細な理由・改善のご意見", kr: "상세 사유 및 개선 의견" }, // new
        detailPlaceholder: { jp: "プラットフォームの運営で残念だった点や改善してほしい点を自由にお書きいただけると、サービス改善の大きな助けになります。（最大500文字）", kr: "플랫폼 운영에 아쉬웠던 점이나 개선할 점을 자유롭게 적어주시면 서비스 개선에 큰 도움이 됩니다. (최대 500자)" }, // new
        submit: { jp: "退会を申し込む", kr: "탈퇴 신청하기" }, // new
        submitting: { jp: "送信中...", kr: "신청 중..." }, // new
        errorOngoing: { jp: "進行中のキャンペーンがあるため、退会のお申し込みができません。", kr: "진행 중인 캠페인이 있어 탈퇴 신청이 불가합니다." }, // new
        errorAlreadyPending: { jp: "すでに承認待ちの退会申請があります。", kr: "이미 처리 대기 중인 탈퇴 신청이 있습니다." }, // new
        errorGeneric: { jp: "退会のお申し込みに失敗しました。時間をおいて再度お試しください。", kr: "탈퇴 신청에 실패했습니다. 잠시 후 다시 시도해 주세요." }, // new
      },
      profile: {
        required: { jp: "必須", kr: "필수" },
        kanaError: { jp: "カナで入力", kr: "가타카나로 입력" },
        phoneError: { jp: "10~15桁", kr: "10~15자리" },
        title: { jp: "プロフィール", kr: "프로필" },
        nameLabel: { jp: "お名前", kr: "이름" },
        nameKanaLabel: { jp: "お名前 (カナ)", kr: "이름 (가타카나)" },
        phoneLabel: { jp: "電話番号", kr: "전화번호" },
        emailLabel: { jp: "メールアドレス", kr: "이메일 주소" },
        emailError: { jp: "メールアドレスの形式が正しくありません", kr: "이메일 주소 형식이 올바르지 않습니다" }, // new
        birthDateLabel: { jp: "生年月日", kr: "생년월일" },
        birthDateError: { jp: "生年月日を入力してください", kr: "생년월일을 입력해 주세요" }, // new
        genderError: { jp: "性別を選択してください", kr: "성별을 선택해 주세요" }, // new
        emailNotice: { jp: "メールアドレスはログインIDです", kr: "이메일 주소는 로그인 ID입니다" }, // new
        saveFailed: { jp: "保存に失敗しました", kr: "저장에 실패했습니다" }, // new
        saving: { jp: "保存中…", kr: "저장 중…" },
        save: { jp: "保存", kr: "저장" },
      },
      bank: {
        required: { jp: "必須", kr: "필수" },
        branchCodeError: { jp: "3桁", kr: "3자리" },
        accountNumberError: { jp: "7桁", kr: "7자리" },
        kanaError: { jp: "カナで入力", kr: "가타카나로 입력" },
        bankRequired: { jp: "銀行を選択", kr: "은행을 선택해 주세요" },
        saveFailed: { jp: "保存に失敗しました", kr: "저장에 실패했습니다" },
        title: { jp: "振込先口座", kr: "입금 계좌" },
        reenterAccount: {
          jp: "セキュリティのため口座番号は再入力してください",
          kr: "보안을 위해 계좌번호를 다시 입력해 주세요",
        },
        bankLabel: { jp: "銀行", kr: "은행" },
        branchName: { jp: "支店名", kr: "지점명" },
        branchCode: { jp: "支店コード (3桁)", kr: "지점 코드 (3자리)" },
        accountNumber: { jp: "口座番号", kr: "계좌번호" },
        accountHolder: { jp: "口座名義 (カナ)", kr: "예금주명 (가타카나)" },
        invoiceNumber: { jp: "適格請求書登録番号 (任意)", kr: "적격청구서 등록번호 (선택)" },
        invoiceNumberHint: { jp: "例: T1234567890123", kr: "예: T1234567890123" },
        invoiceNumberError: { jp: "T + 13桁の数字", kr: "T + 13자리 숫자" },
        saving: { jp: "保存中…", kr: "저장 중…" },
        save: { jp: "保存", kr: "저장" },
      },
      sns: {
        atLeastOne: {
          jp: "1つ以上のSNSアカウントを追加してください",
          kr: "1개 이상의 SNS 계정을 추가해 주세요",
        },
        handleRequired: { jp: "ハンドルを入力してください", kr: "핸들을 입력해 주세요" },
        followerInvalid: { jp: "フォロワー数は数字のみ", kr: "팔로워 수는 숫자만" },
        saveFailed: { jp: "保存に失敗しました", kr: "저장에 실패했습니다" },
        title: { jp: "SNSアカウント", kr: "SNS 계정" },
        saving: { jp: "保存中…", kr: "저장 중…" },
        save: { jp: "保存", kr: "저장" },
      },
      address: {
        title: { jp: "配送先住所", kr: "배송지 주소" },
        saveFailed: { jp: "保存に失敗しました", kr: "저장에 실패했습니다" },
        saving: { jp: "保存中…", kr: "저장 중…" },
        save: { jp: "保存", kr: "저장" },
      },
    },
    auth: {
      lineReturn: {
        errorReceive: {
          jp: "ログイン情報を受信できませんでした",
          kr: "로그인 정보를 수신하지 못했습니다",
        },
        errorLogin: { jp: "ログインに失敗しました", kr: "로그인에 실패했습니다" },
        loggingIn: { jp: "LINEでログイン中…", kr: "LINE으로 로그인 중…" },
      },
      login: {
        intro: {
          jp: "LINEアカウントでログイン・新規登録ができます。",
          kr: "LINE 계정으로 로그인·회원가입할 수 있습니다.",
        },
        continueWithLine: { jp: "LINEで続行", kr: "LINE으로 계속하기" },
      },
    },
    browse: {
      loadError: { jp: "読み込みに失敗しました", kr: "불러오지 못했습니다" },
      empty: { jp: "対象のキャンペーンはまだありません", kr: "대상 캠페인이 아직 없습니다" },
    },
    notices: {
      title: { jp: "お知らせ", kr: "알림" },
      loading: { jp: "読み込み中…", kr: "불러오는 중…" },
      empty: { jp: "現在、お知らせはありません。", kr: "공지사항이 없습니다" },
      newBadge: { jp: "新着", kr: "신규" },
      loadError: { jp: "お知らせを取得できませんでした", kr: "공지사항을 불러올 수 없습니다" },
      detailNotFound: { jp: "お知らせが見つかりませんでした", kr: "공지를 찾을 수 없습니다" },
      detailLoadError: { jp: "お知らせを取得できませんでした", kr: "공지를 불러올 수 없습니다" },
      invalidAccess: { jp: "不正なアクセスです", kr: "잘못된 접근입니다" },
    },
    notFound: {
      heading: { jp: "ページが見つかりません", kr: "페이지를 찾을 수 없습니다" },
      home: { jp: "ホームへ", kr: "홈으로" },
    },
  },
  popup: {
    hideToday: { jp: "今日は表示しない", kr: "오늘 하루 보지 않기" },
    readMore: { jp: "詳しく見る", kr: "자세히 보기" },
    close: { jp: "閉じる", kr: "닫기" },
  },
  builderSurveys: {
    likert: {
      AGREEMENT: {
        step1: { jp: "全く同意しない", kr: "전혀 그렇지 않다" }, // new
        step2: { jp: "同意しない", kr: "그렇지 않다" }, // new
        step3: { jp: "どちらともいえない", kr: "보통이다" }, // new
        step4: { jp: "同意する", kr: "그렇다" }, // new
        step5: { jp: "強く同意する", kr: "매우 그렇다" }, // new
      },
      SATISFACTION: {
        step1: { jp: "非常に不満", kr: "매우 불만족" }, // new
        step2: { jp: "不満", kr: "불만족" }, // new
        step3: { jp: "どちらともいえない", kr: "보통" }, // new
        step4: { jp: "満足", kr: "만족" }, // new
        step5: { jp: "非常に満足", kr: "매우 만족" }, // new
      },
      FREQUENCY: {
        step1: { jp: "全くない", kr: "전혀 안 함" }, // new
        step2: { jp: "めったにない", kr: "거의 안 함" }, // new
        step3: { jp: "ときどき", kr: "가끔" }, // new
        step4: { jp: "よく", kr: "자주" }, // new
        step5: { jp: "いつも", kr: "항상 함" }, // new
      },
      NUMERIC: {
        // t() 는 파라미터 보간을 지원하지 않아 접미사만 둔다 — 호출부가 `${step}` 뒤에 붙인다.
        pointSuffix: { jp: "点", kr: "점" }, // new
      },
    },
  },
} as const;
