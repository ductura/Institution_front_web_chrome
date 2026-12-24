// NF-N-OBRAZ-WEB: pure rules of the publication state column and of the bulk dialog. No network call.
import { objavaMessages as text } from "./messages.hr";
import type { ObjavaOutcome } from "./contract";
import type { TargetMap } from "../skupno/targets";
import { DEFAULT_STAMP, type Stamp } from "../../../settings/region/region";

/** One chosen person: the name shown and the work the server names (null while it names none). */
export type Candidate = {
  readonly name: string; readonly documentId: string | null;
  /** The submission the list shows for the work; null or missing while it shows none. */
  readonly submissionRevision?: number | null;
};

/** Publication dates confirmed by the server on this page, by work. */
export type Published = ReadonlyMap<string, string>;

/** Works to publish (alphabetical by name, PRODUCT §5) and the chosen people who have none. */
export function planOf(people: readonly Candidate[]): { sent: readonly (Candidate & { documentId: string })[]; left: number } {
  const sorted = [...people].sort((a, b) => a.name.localeCompare(b.name, "hr"));
  const sent = sorted.flatMap((p) => (p.documentId === null ? [] : [{ ...p, documentId: p.documentId }]));
  return { sent, left: sorted.length - sent.length };
}

/** The submission first named for each work while its revision was the one the list shows, by work. */
export type Seen = ReadonlyMap<string, string>;

/** Adds the works named for the first time. An id once kept is never replaced: a later one is another submission. */
export function remember(seen: Seen, sent: readonly (Candidate & { documentId: string })[], targets: TargetMap): Seen {
  const next = new Map(seen);
  for (const p of sent) {
    const target = targets.get(p.documentId);
    if (target?.submissionId && target.revision === (p.submissionRevision ?? null) && !next.has(p.documentId)) next.set(p.documentId, target.submissionId);
  }
  return next;
}

/**
 * The works whose current submission is not the one the list shows, or not the one first seen for it (the revision
 * alone may stay the same). A work the server did not name counts too.
 */
export function changedSince<P extends Candidate & { documentId: string }>(sent: readonly P[], targets: TargetMap, seen: Seen): P[] {
  return sent.filter((p) => {
    const target = targets.get(p.documentId);
    const first = seen.get(p.documentId);
    return target?.revision !== (p.submissionRevision ?? null) || (first !== undefined && target.submissionId !== first);
  });
}

/** "13. 12. 2026." in Zagreb time; null when unreadable. */
export function dateOf(iso: string, stamp: Stamp = DEFAULT_STAMP): string | null {
  const ms = Date.parse(iso);
  return Number.isNaN(ms) ? null : stamp.date(ms);
}

/** The state of one row: only a publication the server confirmed on this page; otherwise null, and the list says so once. */
export function stateOf(published: Published, documentId: string | null, stamp: Stamp = DEFAULT_STAMP): string | null {
  const at = documentId === null ? undefined : published.get(documentId);
  if (at === undefined) return null;
  const date = dateOf(at, stamp);
  return date === null ? text.publishedNoDate : text.published(date);
}

export function failureText(outcome: Exclude<ObjavaOutcome, { kind: "odgovor" }>): string {
  if (outcome.kind === "nepoznato") return text.failed.unknown;
  const refused = outcome.kind === "greska" ? text.failed[outcome.code] : text.failed.signedOut;
  return outcome.unconfirmed ? `${refused} ${text.earlierUnknown}` : refused;
}
