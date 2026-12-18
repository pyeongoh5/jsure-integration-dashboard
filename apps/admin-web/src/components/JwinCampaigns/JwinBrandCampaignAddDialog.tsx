import { useEffect, useState } from "react";
import { Button, Dialog } from "@/components/ui";
import {
  createBrandCampaign,
  fetchBrandAccounts,
  jwinErrorMessage,
  type AdminBrandAccount,
} from "@/domains/jwin";
import { useT } from "@/lib/i18n";
import styles from "./JwinBrandCampaignAddDialog.module.css";

type Props = {
  open: boolean;
  campaignId: string;
  /** 이미 참여 중인 브랜드는 고를 수 없다 (한 시즌에 중복 참여 금지) */
  participatingBrandIds: string[];
  onClose: () => void;
  onAdded: () => void;
};

/** 등록된 브랜드를 골라 시즌에 참여시킨다 — 게시 시각은 시즌이, 당첨 상한은 참여 편집이 갖는다. */
export function JwinBrandCampaignAddDialog({
  open,
  campaignId,
  participatingBrandIds,
  onClose,
  onAdded,
}: Props) {
  const t = useT();
  const [accounts, setAccounts] = useState<AdminBrandAccount[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setError(null);
    setSelectedIds([]);
    fetchBrandAccounts()
      .then((result) => {
        if (!cancelled) setAccounts(result.accounts);
      })
      .catch((caught: unknown) => {
        if (!cancelled) setError(jwinErrorMessage(caught, t("jwin.connect.accountsLoadFailed")));
      });
    return () => {
      cancelled = true;
    };
  }, [open, t]);

  const selectable = accounts.filter(
    (account) => !participatingBrandIds.includes(account.id),
  );

  const toggle = (accountId: string) => {
    setSelectedIds((current) =>
      current.includes(accountId)
        ? current.filter((id) => id !== accountId)
        : [...current, accountId],
    );
  };

  /**
   * 참여 생성은 브랜드 하나씩이라 고른 수만큼 순서대로 보낸다 — 일괄 엔드포인트를
   * 따로 두지 않는다(한 번에 고르는 수가 많아야 브랜드 계정 수만큼이다).
   * 중간에 실패해도 앞서 만들어진 참여는 남으므로, 실패한 브랜드만 알려주고
   * 목록은 닫을 때 다시 읽는다.
   */
  const handleSubmit = async () => {
    if (selectedIds.length === 0) {
      setError(t("jwin.campaign.brands.selectBrand"));
      return;
    }
    setSaving(true);
    setError(null);
    const failedIds: string[] = [];
    for (const brandAccountId of selectedIds) {
      try {
        await createBrandCampaign({ campaignId, brandAccountId });
      } catch {
        failedIds.push(brandAccountId);
      }
    }
    setSaving(false);
    if (failedIds.length > 0) {
      const names = failedIds
        .map((id) => accounts.find((account) => account.id === id)?.label ?? id)
        .join(", ");
      setError(t("jwin.campaign.brands.addPartialFailed", { names }));
      // 성공한 건은 빼고 실패분만 남겨 다시 시도할 수 있게 한다.
      setSelectedIds(failedIds);
      return;
    }
    onAdded();
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t("jwin.campaign.brands.add")}
      footer={
        <>
          <Button variant="secondary" size="md" onClick={onClose} disabled={saving}>
            {t("jwin.common.cancel")}
          </Button>
          <Button variant="primary" size="md" onClick={handleSubmit} disabled={saving}>
            {saving ? t("jwin.common.saving") : t("jwin.prize.action.register")}
          </Button>
        </>
      }
    >
      <div className={styles.body}>
        <div className={styles.field}>
          <span className={styles.label}>{t("jwin.connect.brandAccount")}</span>
          <span className={styles.hint}>{t("jwin.campaign.brands.selectBrands")}</span>
          {/* 체크박스 목록 — select multiple 은 수식 키를 눌러야 복수 선택이 된다. */}
          {selectable.length === 0 ? (
            <span className={styles.hint}>
              {t("jwin.campaign.brands.noSelectableBrands")}
            </span>
          ) : (
            <ul className={styles.options}>
              {selectable.map((account) => (
                <li key={account.id}>
                  <label className={styles.option}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(account.id)}
                      onChange={() => toggle(account.id)}
                      disabled={saving}
                    />
                    <span>
                      {account.xUsername
                        ? `${account.label} (@${account.xUsername})`
                        : account.label}
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </div>

        {error && <span className={styles.error}>{error}</span>}
      </div>
    </Dialog>
  );
}
