import type { SummaryRead } from "../../../../../../../src/components/predaja/BeforeSubmit.tsx";
import type { SummaryOutcome } from "../../../../../../../src/client/process-summary.ts";
import type { LocalCall } from "../../../../../../../src/client/submission.ts";
import type { TextNode } from "../work-read.ts";
import { wordCount } from "../submit/model.ts";
import { placesOf, type Place } from "./places";

// WEB-2108 (PD-1, PD-4): step 3 reads the process summary and the notes from
// the server instead of the fixed "unavailable". The summary needs the work's
// document, which only evidence.open.post names; nothing here guesses one.

/** The work as evidence.open.post gave it; only `ready` names a document. */
export type StepWork =
  | { readonly kind: "ready"; readonly documentId: string; readonly revision?: number; readonly nodes?: readonly TextNode[]; readonly cited?: number;
      readonly snapshot?: { readonly hash: string; readonly head: string | null; readonly submitted: boolean } }
  | { readonly kind: "empty" | "unavailable" | "loading" | "notice" | "signIn" };

export type SummaryPorts = {
  readonly readWork: (assignmentId: string) => Promise<StepWork>;
  readonly readSummary: (documentId: string) => Promise<SummaryOutcome>;
};

/** A read summary with the work's document, whose event marks (WEB-1305) are read once beside it. */
export type StepSummaryReady = Extract<SummaryRead, { kind: "ready" }> & { readonly documentId: string };

/** What step 3 shows in the summary column, or that the session has ended. */
export type StepSummary = Exclude<SummaryRead, { kind: "ready" }> | StepSummaryReady | { readonly kind: "signIn" };

const UNREACHED = { kind: "unavailable" } as const;

/**
 * The summary of the assignment's work. A work with no text yet has nothing to
 * summarise (`unavailable`, no retry); a failed read may be repeated (`error`).
 * Neither holds the submission (§5 rule 11).
 */
export async function readStepSummary(assignmentId: string, ports: SummaryPorts): Promise<StepSummary> {
  return (await readStepChecks(assignmentId, ports)).summary;
}

/** NF-3 PR-3: the summary and the places left for a source in the server's text (null when it was not read). */
export type StepChecks = {
  /** Before the summary, for a second read that gates only the new annotations. */
  readonly opening?: Extract<StepWork, { kind: "ready" }>;
  readonly summary: StepSummary;
  readonly places: readonly Place[] | null;
  /** IDE-F3-WEB-PREDAJA-BLOK: words of that same text, as the server counts them; absent when it was not read. */
  readonly words?: number;
  /** That same text, for the sheet of paper beside the checks; absent when it was not read. */
  readonly nodes?: readonly TextNode[];
  /** NF-3 PR-10: the revision the server confirmed, which step 4 submits; null when it was not read. */
  readonly confirmed?: { readonly documentId: string; readonly revision: number } | null;
};

/** Never bind a summary read by document alone to a moving head or a withdrawn submission. */
export async function verifySummaryWork(
  assignmentId: string, opening: StepChecks["opening"], submitted: boolean, read: SummaryPorts["readWork"],
): Promise<{ documentId: string; revision: number } | null> {
  const snapshot = opening?.snapshot;
  if (!opening || !snapshot || snapshot.submitted !== submitted || !snapshot.head || !snapshot.hash) return null;
  const { documentId, revision } = opening;
  if (revision === undefined || !Number.isSafeInteger(revision) || revision <= 0) return null;
  const after = await read(assignmentId).catch(() => UNREACHED);
  if (after.kind !== "ready" || after.documentId !== documentId || after.revision !== revision
    || after.snapshot?.submitted !== submitted || after.snapshot.head !== snapshot.head || after.snapshot.hash !== snapshot.hash) return null;
  return { documentId, revision };
}

/** One read supplies the work for both the checks and the summary. */
export async function readStepChecks(assignmentId: string, ports: SummaryPorts): Promise<StepChecks> {
  const work: StepWork = await ports.readWork(assignmentId).catch(() => UNREACHED);
  if (work.kind === "signIn") return { summary: { kind: "signIn" }, places: null };
  if (work.kind === "empty") return { summary: { kind: "unavailable" }, places: [] };
  if (work.kind !== "ready") return { summary: { kind: "error" }, places: null };
  const places = work.nodes === undefined ? null : placesOf(work.nodes);
  const words = work.nodes === undefined ? undefined : wordCount(work.nodes);
  const confirmed = Number.isInteger(work.revision) ? { documentId: work.documentId, revision: work.revision as number } : null;
  const outcome: SummaryOutcome = await ports.readSummary(work.documentId).catch(() => UNREACHED);
  if (outcome.kind === "ok") return { opening: work, summary: { kind: "ready", summary: outcome.summary, documentId: work.documentId }, places, words, confirmed, nodes: work.nodes };
  return { summary: outcome.kind === "signedOut" ? { kind: "signIn" } : { kind: "error" }, places, words, confirmed, nodes: work.nodes };
}

/** The summary sections whose items are events a student can supplement or dispute (WEB-1305). */
export type SummaryEventSection = "sessions" | "pastes" | "gaps";

/**
 * The event id the event-disputes route keeps a mark under: the section and the item's place in
 * the server's list, as the contract's examples write it ("pastes/0", "sessions/1").
 */
export function summaryEventId(section: SummaryEventSection, index: number): string {
  return `${section}/${index}`;
}

/** What the shared client answers for one notes route. */
export type ClientAnswer = { ok: true; status: number; body: unknown } | { ok: false; status: number; code?: string };

export type NotesClient = {
  readonly list: (assignmentId: string) => Promise<ClientAnswer>;
  readonly add: (assignmentId: string, text: string, requestKey?: string) => Promise<ClientAnswer>;
};

const failed = (answer: Extract<ClientAnswer, { ok: false }>) =>
  ({ ok: false, status: answer.status, code: answer.code ?? "unavailable" }) as const;

/**
 * The notes transport over the shared client. The server answers a new note
 * with the note itself (201); src/client reads it as `{ note }`, so it is
 * wrapped here, never rebuilt from what was typed.
 */
export function notesCall(client: NotesClient): LocalCall {
  return async (id, { params, body }) => {
    if (id === "student.submission-notes.get") {
      const answer = await client.list(params.assignmentId);
      return answer.ok ? answer : failed(answer);
    }
    if (id === "student.submission-notes.post" && body !== undefined) {
      const answer = await client.add(body.assignmentId, body.text, body.requestKey);
      return answer.ok ? { ok: true, status: answer.status, body: { note: answer.body } } : failed(answer);
    }
    return { ok: false, status: 0, code: "client_rejected" };
  };
}
