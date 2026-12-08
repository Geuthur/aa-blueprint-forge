// React
import React from "react";

// Third Party
import { AlertCircle, Store } from "lucide-react";
import { Alert, Card, Form, Spinner } from "react-bootstrap";
import { useTranslation } from "react-i18next";

// AA bpforge
import type { BlueprintItem } from "@/Components/BlueprintTable/BlueprintTableColumns";
import { entryMatches, type CatalogEntry } from "@/Components/Main/catalogEntries";
import { OwnerCard } from "@/Components/Main/OwnerCard";

// Styles
import styles from "@/Styles/modules/Blueprint.module.css";

interface CatalogDirectorySectionProps {
  entries: CatalogEntry[];
  isLoading: boolean;
  isError: boolean;
  searchTerm: string;
  onSearchChange: (value: string) => void;
  isSearchFetching: boolean;
  searchResults: Record<number, BlueprintItem[]> | null;
  onSelectShop: (entry: CatalogEntry, defaultFilter?: "all" | "bpo" | "bpc") => void;
}

export const CatalogDirectorySection: React.FC<CatalogDirectorySectionProps> = ({
  entries,
  isLoading,
  isError,
  searchTerm,
  onSearchChange,
  isSearchFetching,
  searchResults,
  onSelectShop,
}) => {
  const { t } = useTranslation();

  const filteredShops = React.useMemo(() => {
    if (!searchTerm.trim()) {
      return entries;
    }
    const lower = searchTerm.toLowerCase();
    return entries.filter((entry) => {
      const matchesOwner = [entry.owner, ...entry.members].some((o) =>
        o.name.toLowerCase().includes(lower),
      );
      const matchesBlueprints = Boolean(entryMatches(entry, searchResults));
      return matchesOwner || matchesBlueprints;
    });
  }, [entries, searchTerm, searchResults]);

  return (
    <section className="d-flex flex-column gap-3">
      <Card className="bg-secondary border-0 shadow-sm">
        <Card.Body className="p-3 d-flex flex-wrap align-items-center justify-content-between gap-3">
          <div>
            <h4 className="mb-1 fw-bold">{t("Public Blueprint Catalog")}</h4>
            <p className="text-light small mb-0">
              {t(
                "Browse authorized blueprint providers, inspect their available BPO and BPC catalogs, and place orders."
              )}
            </p>
          </div>
          <div className={`${styles["catalog-search-input"]} position-relative`}>
            <Form.Control
              type="text"
              placeholder={t("Search catalogs or blueprints…")}
              value={searchTerm}
              onChange={(e) => onSearchChange(e.target.value)}
              className="pe-5"
            />
            {isSearchFetching && (
              <div
                className="position-absolute end-0 top-50 translate-middle-y me-3 pe-none"
              >
                <Spinner animation="border" size="sm" variant="primary" />
              </div>
            )}
          </div>
        </Card.Body>
      </Card>

      {isLoading && (
        <div className="text-center py-5">
          <Spinner animation="border" variant="primary" />
          <div className="text-light mt-2">{t("Loading public catalogs…")}</div>
        </div>
      )}

      {isError && (
        <Alert variant="danger" className="d-flex align-items-center gap-2">
          <AlertCircle size={18} />
          <span>{t("Failed to load public blueprint catalogs.")}</span>
        </Alert>
      )}

      {!isLoading && !isError && filteredShops.length === 0 && (
        <Card className="bg-secondary text-light border-0 shadow-sm">
          <Card.Body className="p-5 text-center text-light">
            <Store size={48} className="mb-2 opacity-50" />
            <div className="fs-5">{t("No catalogs found")}</div>
            <p className="small text-light mb-0">
              {searchTerm.trim()
                ? t("No public catalogs or blueprints match your search.")
                : t("There are currently no public blueprint providers active.")}
            </p>
          </Card.Body>
        </Card>
      )}

      {!isLoading && !isError && filteredShops.length > 0 && (
        <div className="row g-3">
          {filteredShops.map((entry) => (
            <div key={`${entry.kind}-${entry.id}`} className="col-12 col-md-6 col-lg-4">
              <OwnerCard
                owner={entry.owner}
                members={entry.kind === "account" ? entry.members : undefined}
                matchingBlueprints={entryMatches(entry, searchResults)}
                onSelect={(_owner, initialType) => onSelectShop(entry, initialType)}
              />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
