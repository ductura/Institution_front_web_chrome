import type { Report, ReportStatus } from "./read";

/** How many of the read reports stand in each state the contract has, in the order the tiles show them. */
export function countByState(reports: readonly Report[]): readonly { status: ReportStatus; count: number }[] {
  return (["received", "resolved"] as const).map((status) => ({ status, count: reports.filter((r) => r.status === status).length }));
}
