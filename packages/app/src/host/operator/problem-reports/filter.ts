import { problemReportsMessages as t } from "./messages.hr";
import type { Report } from "./read";

export const ALL = "all";
export type ReportFilter = { readonly category: Report["category"] | typeof ALL; readonly status: Report["status"] | typeof ALL };
export const NO_FILTER: ReportFilter = { category: ALL, status: ALL };

/** Choices of the two filters; the values are the contract's own, so a choice can never name a state the server lacks. */
export const categoryOptions = [{ value: ALL, label: t.filterAll }, ...(["technical", "course", "account"] as const).map((value) => ({ value, label: t.categories[value].label }))];
export const stateOptions = [{ value: ALL, label: t.filterAll }, ...(["received", "resolved"] as const).map((value) => ({ value, label: t.stateNames[value] }))];

/** The reports that pass both filters; the read is not repeated, the filter only narrows what was read. */
export function filterReports(reports: readonly Report[], filter: ReportFilter): Report[] {
  return reports.filter((r) => (filter.category === ALL || r.category === filter.category) && (filter.status === ALL || r.status === filter.status));
}

/** A value from a select element, accepted only when it is one of the offered choices (else the filter stays open). */
export function parseChoice<T extends string>(value: string, options: readonly { value: string }[]): T | typeof ALL {
  return options.some((o) => o.value === value) ? (value as T) : ALL;
}
