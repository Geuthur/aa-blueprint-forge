// React
import { useMemo, useState } from "react";

// Third Party
import { BaseSectionHeader, renderTooltip } from "aa-geuthur-react";
import { RefreshCw } from "lucide-react";
import { parseAsInteger, useQueryState } from "nuqs";
import { Button, Form } from "react-bootstrap";
import { useTranslation } from "react-i18next";

// AA bpforge
import type { BlueprintItem } from "@/Components/BlueprintTable/BlueprintTableColumns";
import { CatalogDetailSection } from "@/Components/Main/CatalogDetailSection";
import { CatalogDirectorySection } from "@/Components/Main/CatalogDirectorySection";
import {
  buildCatalogEntries,
  catalogEntryKey,
  type CatalogEntry,
} from "@/Components/Main/catalogEntries";
import {
  useAccountBlueprints,
  useCatalogBlueprints,
  useCreateOrder,
  usePublicCatalogs,
  useSearchPublicBlueprints,
} from "@/Components/Main/Hooks";
import type { CartItem } from "@/Components/Main/OrderModal";

// Styles
import styles from "@/Styles/modules/Blueprint.module.css";

function MainPage() {
  const { t } = useTranslation();

  const [selectedCatalogId, setSelectedCatalogId] = useQueryState("catalog", parseAsInteger);
  const [legacyShopId] = useQueryState("shop", parseAsInteger);
  const [selectedAccountId, setSelectedAccountId] = useQueryState("account", parseAsInteger);
  const activeCatalogId = selectedAccountId ? null : (selectedCatalogId ?? legacyShopId);
  const activeAccountId = selectedAccountId ?? null;
  const isCatalogOpen = Boolean(activeCatalogId || activeAccountId);

  const [catalogTypeFilter, setCatalogTypeFilter] = useState<"all" | "bpo" | "bpc">("all");
  const [cart, setCart] = useState<Map<number, CartItem>>(new Map());
  const [showOrderModal, setShowOrderModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  // Load public catalogs
  const {
    data: shops = [],
    isLoading: isShopsLoading,
    isError: isShopsError,
    refetch: refetchShops,
  } = usePublicCatalogs();

  const entries = useMemo(() => buildCatalogEntries(shops), [shops]);

  const selectedOwner = activeAccountId
    ? entries.find((e) => e.kind === "account" && e.id === activeAccountId)?.owner
    : (shops.find((s) => s.id === activeCatalogId) ?? undefined);

  // Load blueprints for the selected owner or account
  const ownerBlueprints = useCatalogBlueprints(activeCatalogId);
  const accountBlueprints = useAccountBlueprints(activeAccountId);
  const {
    data: blueprints = [],
    isLoading: isBlueprintsLoading,
    refetch: refetchBlueprints,
  } = activeAccountId ? accountBlueprints : ownerBlueprints;

  const trimmedSearch = searchTerm.trim();
  const isSearchingBlueprints = trimmedSearch.length >= 2;

  // Search blueprints across public catalogs when search term >= 2 characters
  const { data: searchResults = [], isFetching: isSearchFetching } = useSearchPublicBlueprints(
    trimmedSearch,
    isSearchingBlueprints && !isCatalogOpen,
  );

  const matchingByOwner = useMemo(() => {
    const map: Record<number, BlueprintItem[]> = {};
    for (const bp of searchResults) {
      if (!map[bp.owner_id]) {
        map[bp.owner_id] = [];
      }
      map[bp.owner_id].push(bp as BlueprintItem);
    }
    return map;
  }, [searchResults]);

  // Order submission mutation
  const orderMutation = useCreateOrder();

  // One order per owner: a combined account catalog can hold blueprints of several characters
  const submitOrder = async (note: string) => {
    if (!isCatalogOpen) throw new Error("No catalog selected.");
    const byOwner = new Map<number, CartItem[]>();
    for (const item of cart.values()) {
      const ownerId = item.blueprint.owner_id;
      byOwner.set(ownerId, [...(byOwner.get(ownerId) ?? []), item]);
    }
    for (const [ownerId, ownerItems] of byOwner) {
      await orderMutation.mutateAsync({
        owner_id: ownerId,
        note,
        items: ownerItems.map((c) => ({
          blueprint_id: c.blueprint.item_id,
          quantity: c.quantity,
          runs: c.runs,
        })),
      });
      // Placed orders leave the cart, so a retry after an error does not repeat them
      setCart((prev) => {
        const next = new Map(prev);
        ownerItems.forEach((c) => next.delete(c.blueprint.item_id));
        return next;
      });
    }
    setShowOrderModal(false);
  };

  // Cart operations
  const handleToggleSelect = (bp: BlueprintItem) => {
    setCart((prev) => {
      const next = new Map(prev);
      if (next.has(bp.item_id)) {
        next.delete(bp.item_id);
      } else {
        next.set(bp.item_id, {
          blueprint: bp,
          quantity: 1,
          runs: bp.is_original ? 10 : bp.runs,
        });
      }
      return next;
    });
  };

  const handleUpdateQuantity = (blueprintId: number, quantity: number) => {
    setCart((prev) => {
      const next = new Map(prev);
      const item = next.get(blueprintId);
      if (item) {
        next.set(blueprintId, { ...item, quantity });
      }
      return next;
    });
  };

  const handleUpdateRuns = (blueprintId: number, runs: number | null) => {
    setCart((prev) => {
      const next = new Map(prev);
      const item = next.get(blueprintId);
      if (item) {
        next.set(blueprintId, { ...item, runs });
      }
      return next;
    });
  };

  const handleRemoveItem = (blueprintId: number) => {
    setCart((prev) => {
      const next = new Map(prev);
      next.delete(blueprintId);
      return next;
    });
  };

  const openCatalog = (entry: CatalogEntry | null, initialType: "all" | "bpo" | "bpc" = "all") => {
    setSelectedCatalogId(entry?.kind === "owner" ? entry.id : null);
    setSelectedAccountId(entry?.kind === "account" ? entry.id : null);
    setCatalogTypeFilter(initialType);
    setCart(new Map());
  };

  const handleBackToDirectory = () => openCatalog(null);

  const selectedEntryKey = activeAccountId
    ? catalogEntryKey({ kind: "account", id: activeAccountId })
    : activeCatalogId
      ? catalogEntryKey({ kind: "owner", id: activeCatalogId })
      : "";

  return (
    <main className="d-flex flex-column gap-3">
      {/* Top Header */}
      <BaseSectionHeader
        name={
          selectedOwner
            ? selectedOwner.name
            : isCatalogOpen
              ? t("Blueprint Catalog")
              : t("Blueprints")
        }
      >
        <div className="d-flex align-items-center gap-2">
          {isCatalogOpen &&
            renderTooltip(
              t("All Blueprints"),
              <Button
                variant="secondary"
                size="sm"
                aria-label={t("All Blueprints")}
                onClick={handleBackToDirectory}
                className="d-flex align-items-center gap-1"
              >
                <span>{t("All Blueprints")}</span>
              </Button>
            )}

          {/* Catalog select dropdown */}
          <Form.Select
            size="sm"
            value={selectedEntryKey}
            aria-label={t("Select Catalog")}
            onChange={(e) => {
              const val = e.target.value;
              openCatalog(entries.find((entry) => catalogEntryKey(entry) === val) ?? null);
            }}
            className={styles["catalog-select-dropdown"]}
          >
            <option value="">{t("All Blueprints (Overview)")}</option>
            {entries.map((entry) => (
              <option key={catalogEntryKey(entry)} value={catalogEntryKey(entry)}>
                {entry.owner.name} (
                {entry.kind === "account"
                  ? t("All Characters")
                  : entry.owner.is_corporation
                    ? t("Corporation")
                    : t("Personal")}
                )
              </option>
            ))}
          </Form.Select>

          {!isCatalogOpen &&
            renderTooltip(
              t("Refresh"),
              <Button
                variant="secondary"
                size="sm"
                onClick={() => refetchShops()}
                className="d-flex align-items-center gap-1"
              >
                <RefreshCw size={14} />
                <span className="d-none d-sm-inline">{t("Refresh")}</span>
              </Button>
            )}
        </div>
      </BaseSectionHeader>

      {/* View 1: Public Blueprint Catalog Directory */}
      {!isCatalogOpen && (
        <CatalogDirectorySection
          entries={entries}
          isLoading={isShopsLoading}
          isError={isShopsError}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          isSearchFetching={isSearchFetching}
          searchResults={matchingByOwner}
          onSelectShop={(entry, initialType) => openCatalog(entry, initialType ?? "all")}
        />
      )}

      {/* View 2: Selected Owner Blueprint Catalog */}
      {isCatalogOpen && (
        <CatalogDetailSection
          selectedOwner={selectedOwner}
          isAccount={Boolean(activeAccountId)}
          blueprints={blueprints}
          isBlueprintsLoading={isBlueprintsLoading}
          catalogTypeFilter={catalogTypeFilter}
          onCatalogTypeFilterChange={setCatalogTypeFilter}
          cart={cart}
          onToggleSelect={handleToggleSelect}
          onUpdateQuantity={handleUpdateQuantity}
          onUpdateRuns={handleUpdateRuns}
          onRemoveItem={handleRemoveItem}
          onClearCart={() => setCart(new Map())}
          showOrderModal={showOrderModal}
          onOpenOrderModal={() => setShowOrderModal(true)}
          onCloseOrderModal={() => setShowOrderModal(false)}
          onSubmitOrder={async (note) => {
            await submitOrder(note);
          }}
          isSubmittingOrder={orderMutation.isPending}
          onBackToDirectory={handleBackToDirectory}
          onRefetchBlueprints={() => refetchBlueprints()}
        />
      )}
    </main>
  );
}

export default MainPage;
