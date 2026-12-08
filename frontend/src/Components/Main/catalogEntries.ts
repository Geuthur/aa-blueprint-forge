// AA bpforge
import type { components } from "@/Api/OpenApi";
import type { BlueprintItem } from "@/Components/BlueprintTable/BlueprintTableColumns";

export type PublicOwner = components["schemas"]["OwnerPublicSchema"];

/** One card of the catalog: a single owner or all public characters of one account. */
export interface CatalogEntry {
  kind: "owner" | "account";
  /** Owner ID, or the account ID for a combined entry. */
  id: number;
  /** Data shown on the card; for an account the sums of its characters. */
  owner: PublicOwner;
  /** Owners behind the entry, the owner itself for a single entry. */
  members: PublicOwner[];
}

/** Value of an entry in the catalog dropdown, unique across owners and accounts. */
export const catalogEntryKey = (entry: Pick<CatalogEntry, "kind" | "id">) =>
  `${entry.kind}:${entry.id}`;

function accountOwner(members: PublicOwner[]): PublicOwner {
  const first = members[0];
  const sum = (field: "blueprint_count" | "bpo_count" | "bpc_count") =>
    members.reduce((total, member) => total + (member[field] ?? 0), 0);
  return {
    id: first.account_id as number,
    name: first.account_name ?? first.name,
    is_corporation: false,
    character_id: first.account_character_id ?? null,
    corporation_id: null,
    alliance_id: null,
    blueprint_count: sum("blueprint_count"),
    bpo_count: sum("bpo_count"),
    bpc_count: sum("bpc_count"),
    has_errors: members.some((member) => member.has_errors),
    account_id: first.account_id,
    account_name: first.account_name,
    account_character_id: first.account_character_id,
  };
}

/**
 * Combines the public characters of an account into one entry when the account
 * has enabled it and offers more than one character. The combined entry takes
 * the place of its first character; everything else stays a single entry.
 */
export function buildCatalogEntries(owners: PublicOwner[]): CatalogEntry[] {
  const byAccount = new Map<number, PublicOwner[]>();
  for (const owner of owners) {
    if (owner.account_id != null) {
      byAccount.set(owner.account_id, [...(byAccount.get(owner.account_id) ?? []), owner]);
    }
  }

  const entries: CatalogEntry[] = [];
  const added = new Set<number>();
  for (const owner of owners) {
    const members = owner.account_id != null ? byAccount.get(owner.account_id) : undefined;
    if (!members || members.length < 2) {
      entries.push({ kind: "owner", id: owner.id, owner, members: [owner] });
      continue;
    }
    const accountId = owner.account_id as number;
    if (!added.has(accountId)) {
      added.add(accountId);
      entries.push({ kind: "account", id: accountId, owner: accountOwner(members), members });
    }
  }
  return entries;
}

/** Search hits of all owners behind an entry. */
export function entryMatches(
  entry: CatalogEntry,
  matchesByOwner: Record<number, BlueprintItem[]> | null,
): BlueprintItem[] | undefined {
  if (!matchesByOwner) return undefined;
  const items = entry.members.flatMap((member) => matchesByOwner[member.id] ?? []);
  return items.length > 0 ? items : undefined;
}
