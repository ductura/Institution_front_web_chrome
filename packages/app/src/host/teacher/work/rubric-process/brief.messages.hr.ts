// OC-49: how the work came about beside the rubric, Croatian. Counts and ways to the record only.
import { countHr } from "../../../../../../../src/lib/i18n/hr";

export const briefHr = {
  loading: "Učitavam kako je rad nastao…",
  unavailable: "Sažetak nastanka trenutačno nije moguće učitati.",
  empty: "U zapisu rada još nema zabilježenih događaja.",
  sessions: (n: number): string => countHr(n, "sesija", "sesije", "sesija"),
  comments: (n: number): string => countHr(n, "komentar", "komentara", "komentara"),
  versions: (n: number): string => countHr(n, "poslana verzija", "poslane verzije", "poslanih verzija"),
  statement: (said: string): string => `Izjava o AI: ${said}`,
  notRecorded: { sessions: "Sesije: nije zabilježeno", versions: "Verzije: nije zabilježeno", comments: "Komentari: nije zabilježeno", statement: "Izjava o AI: nije zabilježeno" },
  summary: "Sažetak procesa",
  declaration: "Izjava o AI pomoći",
} as const;
