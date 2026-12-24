// Invented answers of work.assistant-match.get and work.origin-composition-second.get for the assistant match section
// (PIL-P1-PODUDARANJE-KARTA). Tests only; no real person, conversation or text.
import type { MatchCall } from "./contract";
import type { MatchFinding, MatchRead } from "./match-model";

export const DOCUMENT = "izmisljeni-rad-1";

export const FAKE_FINDING: MatchFinding = {
  segmentRef: "odsjecak-3",
  conversationId: "00000000-0000-4000-8000-00000000c001",
  messageId: "00000000-0000-4000-8000-00000000a001",
  runWords: 11,
  recordedAt: "2026-11-18T09:40:00.000Z",
  attachedAt: "2026-11-18T09:40:00.000Z",
};

/** The recorded inputs of the invented work: 3 000 characters in 30 changes. */
export const FAKE_BASIS = { characters: 3000, changes: 30 };

const part = (kind: string, percent: number, changes: number) => ({ kind, percent, characters: percent * 30, changes: percent === 0 ? 0 : changes });

/** The seven parts of the composition, with the given share of `assistant_match` and the rest typed. */
export const fakeParts = (matchPercent: number) => [
  part("typed", 100 - matchPercent, matchPercent === 0 ? 30 : 26), part("assistant_inserted", 0, 0),
  part("assistant_match", matchPercent, 4), part("imported_file", 0, 0),
  part("pasted_known", 0, 0), part("pasted_unknown", 0, 0), part("unknown_input", 0, 0),
];

/** A port that answers with the given read and counts the calls. */
export function fakeMatchCall(read: MatchRead) {
  const calls: string[] = [];
  const call: MatchCall = async (documentId) => { calls.push(documentId); return read; };
  return { call, calls };
}
