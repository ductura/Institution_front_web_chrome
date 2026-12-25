import { pluralHr } from "@/lib/i18n/hr";

export const fateMessages = {
  kept: "Ono što je ostalo u radu",
  discarded: "Ono što je odbačeno",
  count: (n: number): string => `${n} ${pluralHr(n, "promjena", "promjene", "promjena")}`,
} as const;
