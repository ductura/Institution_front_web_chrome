/** The view tabs, in the order of the prototype (`pregled`, PG_TABS). */
export const TAB_IDS = ["tekst", "sazetak", "podrijetlo", "reprodukcija", "usporedba", "izjava"] as const;
export type TabId = (typeof TAB_IDS)[number];
export const DEFAULT_TAB: TabId = "tekst";
export const TAB_PARAM = "kartica";

export const isTab = (value: string | null): value is TabId => value !== null && (TAB_IDS as readonly string[]).includes(value);

/** The tab named in the address (`?kartica=…`); the text tab for anything else. */
export function tabOf(search: string): TabId {
  const value = new URLSearchParams(search).get(TAB_PARAM);
  return isTab(value) ? value : DEFAULT_TAB;
}

/** `/nastavnik/rad/{id}/pregled?kartica=…`: previous and next work keep the open tab (PG-1). */
export function reviewPath(workPath: string, tab: TabId): string {
  return tab === DEFAULT_TAB ? `${workPath}/pregled` : `${workPath}/pregled?${TAB_PARAM}=${tab}`;
}
