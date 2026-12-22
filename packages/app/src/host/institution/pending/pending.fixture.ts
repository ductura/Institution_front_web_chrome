// ADM-PRG-1: stand-in data for the kinds the overview has no read for yet (exports waiting, problem reports).
// The cloud writer replaces these with the real API; the shape is PendingItem. The people are invented.
import type { PendingItem } from "./model";

export const pendingFixture: readonly PendingItem[] = [
  { id: "export-fixture-1", kind: "export", description: "Izvoz podataka studenta čeka preuzimanje", since: "2026-12-17T09:00:00.000Z", path: "/ustanova/izvoz-podataka" },
  { id: "problem-fixture-1", kind: "problem", description: "Prijava: sporo učitavanje popisa kolegija", since: "2026-12-18T14:30:00.000Z", path: "/ustanova/prijave-problema" },
];
