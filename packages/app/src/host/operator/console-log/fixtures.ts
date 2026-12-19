import type { ConsoleLogEntry } from "./read";

/** Invented entries only: names and identifiers are made up. */
export const entry = (seq: number, over: Partial<ConsoleLogEntry> = {}): ConsoleLogEntry => ({
  seq,
  at: `2026-12-${String(1 + (seq % 9)).padStart(2, "0")}T10:00:00.000Z`,
  actorKind: "account",
  actorId: "00000000-0000-4000-8000-000000000001",
  actorRole: "operator",
  actorName: { givenName: "Ana", familyName: "Šimić" },
  systemJob: null,
  action: "logout",
  subjectKind: "session",
  subjectId: null,
  requestId: null,
  sessionId: null,
  deviceLabel: null,
  ...over,
});
