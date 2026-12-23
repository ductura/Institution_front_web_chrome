import { operatorActionsMessages as t } from "./messages.hr";
import { kindKey, kindName, type KindNames } from "../kind-names";
import type { OperatorActionEntry } from "./read";

export { pageOf } from "../operator-log/view";

export type OperatorActionRow = {
  readonly id: string;
  readonly at: string;
  readonly actionKey: string;
  readonly action: string;
  readonly outcomeKey: OperatorActionEntry["outcome"];
  readonly outcome: string;
  /** The operator as a short code, never a name or an address. */
  readonly operator: string;
};
export type OperatorActionFilter = { readonly what: string; readonly outcome: string };
export const NO_FILTER: OperatorActionFilter = { what: "", outcome: "" };

/** One row per entry, newest first (the entry id breaks ties of the same instant). */
export function rowsOf(entries: readonly OperatorActionEntry[], names: KindNames = t.actions): OperatorActionRow[] {
  return [...entries]
    .sort((a, b) => b.at.localeCompare(a.at) || b.entryId.localeCompare(a.entryId))
    .map((entry) => ({
      id: entry.entryId,
      at: entry.at,
      actionKey: kindKey(names, entry.action),
      action: kindName(names, entry.action),
      outcomeKey: entry.outcome,
      outcome: t.outcomes[entry.outcome],
      operator: t.operatorCode.replace("{code}", entry.operatorId.slice(0, 8)),
    }));
}

export const isFiltering = (filter: OperatorActionFilter) => filter.what !== "" || filter.outcome !== "";

/** Rows that match every filter that is set. */
export function filterRows(rows: readonly OperatorActionRow[], filter: OperatorActionFilter): OperatorActionRow[] {
  return rows.filter((row) => (filter.what === "" || row.actionKey === filter.what) && (filter.outcome === "" || row.outcomeKey === filter.outcome));
}
