// NF-O-POTROSNJA-WEB: invented answers for the tests; no real institution, person or work.
import type { UsageData } from "./read";

export const ROLES = ["student", "teacher", "network_engineer", "institution_admin"] as const;

export function usage(month: string, over: { seats?: readonly [number, number | null, number, number | null, number, number | null, number, number | null] | null; refused?: number; requests?: number } = {}): UsageData {
  const s = over.seats === undefined ? [10, 100, 2, 20, 1, 5, 1, 5] as const : over.seats;
  return {
    month,
    asOf: "2026-12-13T08:00:00.000Z",
    seats: s === null ? null : ROLES.map((role, i) => ({ role, occupied: s[i * 2] as number, allowed: s[i * 2 + 1] as number | null })),
    assistant: { providers: [{ providerId: "izmisljeni", requests: over.requests ?? 12, estimatedCostMicroEur: 2_500_000 }], refusedRequests: over.refused ?? 0 },
    storage: { serverDatabaseBytes: 5_242_880, objectBytes: null, objectSource: "not_available" },
  };
}
