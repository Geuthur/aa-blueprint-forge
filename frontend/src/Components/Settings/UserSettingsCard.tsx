// React
import React from "react";

// Third Party
import { BellOff, Users } from "lucide-react";
import { Card } from "react-bootstrap";
import { useTranslation } from "react-i18next";

// Styles
import styles from "@/Styles/modules/SettingsPage.module.css";

interface UserSettingsCardProps {
  disableNotifications: boolean;
  groupPublicCatalog: boolean;
  isPending: boolean;
  isError: boolean;
  onToggleNotifications: (checked: boolean) => void;
  onToggleGroupCatalog: (checked: boolean) => void;
}

export const UserSettingsCard: React.FC<UserSettingsCardProps> = ({
  disableNotifications,
  groupPublicCatalog,
  isPending,
  isError,
  onToggleNotifications,
  onToggleGroupCatalog,
}) => {
  const { t } = useTranslation();

  return (
    <Card className="bg-secondary text-light border-0 shadow-sm">
      <Card.Body className="d-flex align-items-start align-items-sm-center justify-content-between gap-4">
        <div className={styles["setting-copy"]}>
          <div className="d-flex align-items-center gap-2 fw-bold">
            <BellOff size={18} aria-hidden="true" />
            <label htmlFor="disable-notifications">{t("Disable all notifications")}</label>
          </div>
          <p className="mt-2 mb-0 small">
            {t(
              "When enabled, Blueprint Shop will not send notifications to your Alliance Auth or Discord account.",
            )}
          </p>
          {isError && (
            <p className={`mt-2 mb-0 text-danger ${styles["text-xs"]}`} role="alert">
              {t("Could not save this setting. Your previous preference was restored.")}
            </p>
          )}
          {isPending && (
            <p className={`mt-2 mb-0 text-muted ${styles["text-xs"]}`} role="status">
              {t("Saving…")}
            </p>
          )}
        </div>
        <input
          id="disable-notifications"
          className={styles["switch"]}
          type="checkbox"
          role="switch"
          checked={disableNotifications}
          disabled={isPending}
          onChange={(event) => onToggleNotifications(event.currentTarget.checked)}
        />
      </Card.Body>
      <Card.Body className="d-flex align-items-start align-items-sm-center justify-content-between gap-4 border-top border-dark">
        <div className={styles["setting-copy"]}>
          <div className="d-flex align-items-center gap-2 fw-bold">
            <Users size={18} aria-hidden="true" />
            <label htmlFor="group-public-catalog">{t("Combine my characters in the catalog")}</label>
          </div>
          <p className="mt-2 mb-0 small">
            {t(
              "When enabled, the public catalogs of your characters appear as one card for your account. Buyers still place one order per character. Corporations stay separate.",
            )}
          </p>
        </div>
        <input
          id="group-public-catalog"
          className={styles["switch"]}
          type="checkbox"
          role="switch"
          checked={groupPublicCatalog}
          disabled={isPending}
          onChange={(event) => onToggleGroupCatalog(event.currentTarget.checked)}
        />
      </Card.Body>
    </Card>
  );
};
