// ED-OGL-26: which submissions the student can compare and what changed between two of them. Reads only: the versions and the
// comparison come from the routes the history already uses, the word marks from the shared `diffRows`.
import { createApi, transportWithin } from "../../../../../../src/client/api.ts";
import { readSubmissionState, type LocalCall } from "../../../../../../src/client/submission.ts";
import { readTimeMachineVersions } from "../../../../../../src/client/time-machine.ts";
import { diffRows, submittedVersions, type N11Block } from "../../teacher/n11/model";
import type { WordPart } from "../../shared/text-diff/word-diff";
import { historyRows } from "../work-history/work-history";
import { submissionCompareHr as t } from "./messages.hr";

export type Submission = { readonly revision: number; readonly label: string };
export type SubmissionsRead =
  /** Oldest first. `pending`: the last submission has no signed receipt yet, so it is left out. `more`: the server holds older versions. */
  | { readonly kind: "ready"; readonly submissions: readonly Submission[]; readonly pending: boolean; readonly more: boolean }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

const readReceipt: LocalCall = (_id, { params }) =>
  createApi({ fetchImpl: transportWithin(30_000) })("student.submission.get", { params, query: undefined, body: undefined });

export async function readSubmissions(documentId: string, assignmentId?: string): Promise<SubmissionsRead> {
  const [read, state] = await Promise.all([
    readTimeMachineVersions(documentId),
    assignmentId ? readSubmissionState(readReceipt, assignmentId) : null,
  ]);
  if (read.kind === "signedOut" || state?.kind === "session-expired") return { kind: "signedOut" };
  // An unavailable receipt check is not evidence that all versions are confirmed.
  if (read.kind !== "ready" || state?.kind === "greska" || state?.kind === "nepoznato") return { kind: "unavailable" };
  const pending = state?.kind === "ceka" ? state.revision : null;
  // Named before the pending one is left out, so "Predaja 2" is the same submission here and in the history.
  const rows = historyRows(submittedVersions(read.versions), read.more === true);
  return {
    kind: "ready", pending: pending !== null, more: read.more === true,
    submissions: rows.filter(({ revision }) => revision !== pending).map(({ revision, name, day }) => ({ revision, label: t.label(name, day) })).reverse(),
  };
}

/** Changed words with nothing but space between them are one phrase, the deleted one before the added one, as in the sample. */
export function phrases(parts: readonly WordPart[]): readonly WordPart[] {
  const out: WordPart[] = [];
  let removed = "";
  let added = "";
  const flush = () => {
    if (removed) out.push({ kind: "removed", text: removed });
    if (added) out.push({ kind: "added", text: added });
    removed = added = "";
  };
  parts.forEach((part, i) => {
    if (part.kind === "removed") removed += part.text;
    else if (part.kind === "added") added += part.text;
    // Only bridge a shared separator inside a replacement. A run of spaces
    // belonging to just one submission must never become part of the other.
    else if (removed && added && !part.text.trim() && i < parts.length - 1) { removed += part.text; added += part.text; }
    else { flush(); out.push(part); }
  });
  flush();
  return out;
}

/** The changed paragraphs in the order of the text; an empty paragraph that came or went is not a change of the text. */
export function changedParagraphs(blocks: readonly N11Block[]): readonly (readonly WordPart[])[] {
  return diffRows(blocks).flatMap((row) => row.change === "changed" ? [phrases(row.parts)]
    : row.change === "unchanged" || !row.text.trim() ? [] : [[{ kind: row.change, text: row.text }]]);
}
