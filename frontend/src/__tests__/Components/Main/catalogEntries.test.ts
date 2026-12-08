// Third Party
import { describe, expect, it } from "vitest";

// AA bpforge
import {
  buildCatalogEntries,
  entryMatches,
  type PublicOwner,
} from "@/Components/Main/catalogEntries";

const owner = (id: number, extra: Partial<PublicOwner> = {}): PublicOwner => ({
  id,
  name: `Owner ${id}`,
  is_corporation: false,
  blueprint_count: 2,
  bpo_count: 1,
  bpc_count: 1,
  has_errors: false,
  ...extra,
});

const account = { account_id: 7, account_name: "Main", account_character_id: 900 };

describe("buildCatalogEntries", () => {
  it("keeps owners without account as single entries", () => {
    const entries = buildCatalogEntries([owner(1), owner(2)]);

    expect(entries.map((e) => [e.kind, e.id])).toEqual([
      ["owner", 1],
      ["owner", 2],
    ]);
  });

  it("combines the characters of an account at the place of the first one", () => {
    const entries = buildCatalogEntries([
      owner(1),
      owner(2, { ...account }),
      owner(3, { is_corporation: true }),
      owner(4, { ...account, has_errors: true, bpo_count: 3, blueprint_count: 4 }),
    ]);

    expect(entries.map((e) => [e.kind, e.id])).toEqual([
      ["owner", 1],
      ["account", 7],
      ["owner", 3],
    ]);
    const combined = entries[1];
    expect(combined.owner).toMatchObject({
      name: "Main",
      character_id: 900,
      blueprint_count: 6,
      bpo_count: 4,
      bpc_count: 2,
      has_errors: true,
    });
    expect(combined.members.map((m) => m.id)).toEqual([2, 4]);
  });

  it("keeps a single character of an account as owner entry", () => {
    const entries = buildCatalogEntries([owner(2, { ...account })]);

    expect(entries.map((e) => [e.kind, e.id])).toEqual([["owner", 2]]);
  });
});

describe("entryMatches", () => {
  it("collects the search hits of all characters", () => {
    const [entry] = buildCatalogEntries([owner(2, { ...account }), owner(4, { ...account })]);
    const hit = (item_id: number) => ({ item_id }) as never;

    expect(entryMatches(entry, { 2: [hit(1)], 4: [hit(2)] })).toHaveLength(2);
    expect(entryMatches(entry, {})).toBeUndefined();
    expect(entryMatches(entry, null)).toBeUndefined();
  });
});
