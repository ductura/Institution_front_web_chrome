// NF-N-OBRAZ-WEB: pure rules of the publication state column and of the bulk dialog. No network call.
import { objavaMessages as text } from "./messages.hr";
import type { ObjavaOutcome } from "./contract";

/** One chosen person: the name shown and the work the server names (null while it names none). */
export type Candidate = { readonly name: string; readonly documentId: string | null };

/** Publication dates confirmed by the server on this page, by work. */
export type Published = ReadonlyMap<string, string>;

/** Works to publish (alphabetical by name, PRODUCT §5) and the chosen people who have none. */
export function planOf(people: readonly Candidate[]): { sent: readonly (Candidate & { documentId: string })[]; left: number } {
  const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name, "hr"));
  const sent = sorted.flatMap((p) => (p.documentId === null ? [] : [{ ...p, documentId: p.documentId }]));
  return { sent, left: sorted.length - sent.length };
}

/** "13. 12. 2026." in Zagreb time; null when unreadable. */
export function dateOf(iso: string): string | null {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : new Intl.DateTimeFormat("hr-HR", { timeZone: "Europe/Zagreb", day: "numeric", month: "numeric", year: "numeric" }).format(ms);
}

/** The state of one row: only a date the server confirmed on this page; otherwise the honest "not available". */
export function stateOf(published: Published, documentId: string | null): string {
  const at = documentId === null ? undefined : published.get(documentId);
  if (at === undefined) return text.stateUnknown;
  const date = dateOf(at);
  return date === null ? text.publishedNoDate : text.published(date);
}

export function failureText(outcome: Exclude<ObjavaOutcome, { kind: "odgovor" }>): string {
  switch (outcome.kind) {
    case "no-rubric": return text.noRubric;
    case "session-expired": return text.failed.signedOut;
    case "greska": return text.failed[outcome.code];
    case "nepoznato": return text.failed.unknown;
  }
}
