// NF-N-OBRAZ-WEB: pure rules of the publication state column and of the bulk dialog. No network call.
import { objavaMessages as text } from "./messages.hr";
import type { ObjavaOutcome } from "./contract";
import { DEFAULT_STAMP, type Stamp } from "../../../settings/region/region";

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
export function dateOf(iso: string, stamp: Stamp = DEFAULT_STAMP): string | null {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : stamp.date(ms);
}

/** The state of one row: only a date the server confirmed on this page; otherwise the honest "not available". */
export function stateOf(published: Published, documentId: string | null, stamp: Stamp = DEFAULT_STAMP): string {
  const at = documentId === null ? undefined : published.get(documentId);
  if (at === undefined) return text.stateUnknown;
  const date = dateOf(at, stamp);
  return date === null ? text.publishedNoDate : text.published(date);
}

export function failureText(outcome: Exclude<ObjavaOutcome, { kind: "odgovor" }>): string {
  if (outcome.kind === "nepoznato") return text.failed.unknown;
  const refused = outcome.kind === "greska" ? text.failed[outcome.code] : text.failed.signedOut;
  return outcome.unconfirmed ? `${refused} ${text.earlierUnknown}` : refused;
}
