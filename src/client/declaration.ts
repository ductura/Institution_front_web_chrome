// The AI part of the declaration (S31-AI, N-AI-ATT) behind a port, and the real adapter over
// declaration-v3 (WEB-IZJAVA-V2): student.declaration-third.get/put and teacher.declaration-third.get,
// all through createApi (PIL-K-IZJAVA-PORT). v2 also carries `ai.recorded` (the server's record of
// transfers); it is only ever read, never sent, so a write cannot drop it. declaration-fake.ts implements the same port for tests
// and the catalogue only. The student routes are keyed by assignment, so the student's
// `submissionId` here is the assignment id; the teacher's names a student too (`teacherTarget`).
import { browserTransport, createApi, responseMatches, type ApiResult } from "./api";
import type { MigrationOperations } from "./migration-contract-types.generated";

export type DeclarationTurn = {
  readonly seq: number;
  readonly author: "student" | "assistant";
  readonly text: string;
};

export type DeclarationUse = { readonly purpose: string; readonly provider: string; readonly phase: string };

/** `transfer`: text from it entered the work, so it is required. Anything else goes only if picked. */
export type AttachReason = "transfer" | "student_added";

/** A conversation the student may attach, in the exact version the server shows. */
export type StudentConversation = {
  readonly conversationId: string;
  readonly title: string;
  readonly reason: AttachReason;
  readonly requiredBecause?: string;
  readonly assistantName: string;
  readonly throughSeq: number;
  readonly messagesSha256: string;
  readonly turns: readonly DeclarationTurn[];
};

export type Attachment = {
  readonly conversationId: string;
  readonly reason: AttachReason;
  readonly throughSeq: number;
  readonly messagesSha256: string;
};

export type StudentDeclarationRead =
  | { readonly kind: "no_use" | "ai_disabled" | "unavailable" | "signedOut" }
  | { readonly kind: "ready"; readonly uses: readonly DeclarationUse[]; readonly conversations: readonly StudentConversation[] };

export type ConfirmResult =
  | { readonly kind: "confirmed" }
  /** attachment_stale: these conversations changed after the version the student reviewed. */
  | { readonly kind: "stale"; readonly conversationIds: readonly string[] }
  /** The declaration changed on the server since it was read (409, B-6): nothing was confirmed. */
  | { readonly kind: "conflict" }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

/** What the teacher receives: attached conversations only, with no trace of the others (D-41). */
export type TeacherConversation = {
  readonly conversationId: string;
  readonly title: string;
  readonly reason: AttachReason;
  readonly assistantName: string;
  readonly throughSeq: number;
  readonly turns: readonly DeclarationTurn[];
  readonly transferredNote?: string;
};

export type TeacherTransfer = { readonly id: string; readonly heading: string; readonly source: string; readonly text: string };
export type ExternalConversation = { readonly id: string; readonly title: string };

/** The teacher's question beside the declaration (NF-3 PR-20, R-33), as the server holds it. */
export type TeacherQuestion = { readonly questionId: string; readonly text: string };
/** The student's answer, with the wording of the question it answers. */
export type QuestionAnswer = { readonly questionId: string; readonly questionText: string; readonly text: string };
/** What the student sends: the answer to one question, or null to take it back. */
export type AnswerWrite = { readonly questionId: string; readonly text: string } | null;

/** The question and the answer of a teacher read, when the server gives them (PG-6); absent is none. */
export type TeacherQuestionPart = { readonly question?: TeacherQuestion | null; readonly answer?: QuestionAnswer | null };

export type TeacherDeclarationRead =
  | ({ readonly kind: "pending" } & TeacherQuestionPart)
  | { readonly kind: "unavailable" }
  | { readonly kind: "signedOut" }
  | ({ readonly kind: "no_use"; readonly confirmedAt: string } & TeacherQuestionPart)
  | ({
      readonly kind: "ready";
      readonly confirmedAt: string;
      readonly assistantAllowed: boolean;
      readonly uses: readonly DeclarationUse[];
      readonly transfers: readonly TeacherTransfer[];
      readonly conversations: readonly TeacherConversation[];
      readonly external: readonly ExternalConversation[];
    } & TeacherQuestionPart)
  | ({ readonly kind: "withheld" } & WithheldDeclaration & TeacherQuestionPart);

/**
 * A bound declaration while the assignment hides its students' names (ARH-S8c): what the student
 * declared, without the time of the confirmation. The attached files and conversations are counted
 * only: they open with the names.
 */
export type WithheldDeclaration = {
  readonly used: boolean;
  readonly uses: readonly DeclarationUse[];
  readonly conversations: number;
  readonly files: number;
};

export interface DeclarationPort {
  readStudent(submissionId: string): Promise<StudentDeclarationRead>;
  confirm(submissionId: string, attachments: readonly Attachment[]): Promise<ConfirmResult>;
  readTeacher(submissionId: string): Promise<TeacherDeclarationRead>;
}

// ---------------------------------------------------------------------------
// The adapter over declaration-v1. A write is a whole draft on top of the version the view read
// (baseVersion), never on a fresh read: a 409 for that version is a conflict, never a quiet
// success (B-6). The view's two ports (the AI part and the statement) share one session.

export type Call = ReturnType<typeof createApi>;
/** Re-exported for statement.ts, the other half of the declaration step. */
export { browserTransport, createApi, responseMatches };

/** The declaration-v3 operations (WEB-IZJAVA-V2). v2 answers 503 above 500 AI transfers, v3 takes 5000 (ARH-E4). The v1 and v2 routes stay on the server; the web no longer calls them. */
export const STUDENT_GET = "student.declaration-third.get";
export const STUDENT_PUT = "student.declaration-third.put";
export const TEACHER_GET = "teacher.declaration-third.get";
/** Read only after TEACHER_GET answers 503: the route that also has the state "withheld" (ARH-S8c). */
export const TEACHER_WITHHELD_GET = "teacher.declaration-fourth.get";

type StudentState = MigrationOperations["student.declaration-third.get"]["success"]["body"];
type PutBody = MigrationOperations["student.declaration-third.put"]["body"];
type WireHelp = NonNullable<StudentState["draft"]>["humanHelp"];
type WireAi = NonNullable<StudentState["draft"]>["ai"];

/** The 409 codes that mean "someone wrote first": the read is no longer the current version. */
export const VERSION_CONFLICTS: ReadonlySet<string> = new Set(["declaration_conflict", "conflict", "stale_revision", "form_outdated"]);

/**
 * What one view read, by assignment, and the printouts it uploaded since its last saved draft.
 * The view's two ports share it: a write goes on the latest read of either half, so a mount
 * builds both with createDeclarationStepPorts and refreshes the two halves together.
 */
export type DeclarationSession = {
  readonly states: Map<string, StudentState>;
  readonly uploaded: Map<string, readonly string[]>;
};

export function createDeclarationSession(): DeclarationSession {
  return { states: new Map(), uploaded: new Map() };
}

export type StudentRead =
  | { readonly kind: "ok"; readonly state: StudentState }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

/** The student's declaration as the server holds it, kept as the version the view writes on. */
export async function readStudentState(call: Call, session: DeclarationSession, assignmentId: string): Promise<StudentRead> {
  try {
    const result = await call(STUDENT_GET, { params: { assignmentId }, query: undefined, body: undefined });
    if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
    session.states.set(assignmentId, result.body);
    return { kind: "ok", state: result.body };
  } catch {
    return { kind: "unavailable" };
  }
}

/**
 * Whether steps 3 and 4 may send (PIL-K-IZJAVA-VRATA, PRODUCT §5 rule 11, OD-6): read only from the
 * server, never from this browser (no sessionStorage, no `?izjava=`). `unavailable` is a failed read
 * and never opens sending; the server checks the declaration again when the work is submitted.
 */
export type DeclarationGate =
  | {
      readonly kind: "confirmed";
      /** WEB-NUZ-PREDAJA-1 (PR-2): `bound` once the declaration went with a submission. */
      readonly detail?: "confirmed" | "bound";
      readonly confirmedAt?: string | null;
      readonly form?: DeclarationFormRef | null;
    }
  /** The assignment asks for no declaration: the server holds no form and nothing declared. */
  | { readonly kind: "not_required" }
  /** Asked for, and not confirmed for the current revision (none, a draft, or stale). */
  | { readonly kind: "missing"; readonly detail?: "none" | "draft" | "stale"; readonly form?: DeclarationFormRef | null }
  | { readonly kind: "signedOut" }
  | { readonly kind: "unavailable" };

/** The faculty's form the declaration is written on, as the server names it (OD-11). */
export type DeclarationFormRef = { readonly formId: string; readonly formVersion: number };

/** The words of one declaration state, the same everywhere the student sees it (PR-2, P-11). */
export type DeclarationDetail = "none" | "draft" | "stale" | "confirmed" | "bound";

/** The detail of a gate: which of the five states, or null when the gate names none. */
export function declarationDetailOf(gate: DeclarationGate): DeclarationDetail | null {
  if (gate.kind === "confirmed") return gate.detail ?? "confirmed";
  if (gate.kind === "missing") return gate.detail ?? null;
  return null;
}

/**
 * The gate as one read of student.declaration-third.get gives it. This is the one selector of the
 * declaration's state (WEB-NUZ-PREDAJA-1, PR-2): the steps of the submission, the rehearsal and
 * the workspace's top bar all read it, so none of them can say "confirmed" while another refuses.
 */
export function declarationGateFrom(state: StudentState): DeclarationGate {
  const form = formRefOf(state);
  const settled = state.state === "confirmed" || state.state === "bound";
  if (settled && state.payload !== null && state.currentRevision !== null && state.payload.revision === state.currentRevision) {
    return { kind: "confirmed", detail: state.state === "bound" ? "bound" : "confirmed", confirmedAt: state.payload.confirmedAt, form };
  }
  if (state.state === "none" && state.currentForm === null && state.draft === null && state.payload === null) return { kind: "not_required" };
  // The server says outright that the assignment asks for no declaration (G-11): nothing is missing.
  if (state.declarationRequired === false) return { kind: "not_required" };
  // A confirmation for an earlier revision is stale, whatever the server's own word for it.
  const detail = state.state === "stale" || (settled && state.payload !== null) ? "stale" : state.state === "draft" || state.draft !== null ? "draft" : "none";
  return { kind: "missing", detail, form };
}

function formRefOf(state: StudentState): DeclarationFormRef | null {
  const form = state.currentForm ?? state.payload?.form ?? null;
  return form === null ? null : { formId: form.formId, formVersion: form.formVersion };
}

/** Reads the gate from the server; anything but a read that matches the contract is `unavailable`. */
export async function readDeclarationGate(call: Call, assignmentId: string): Promise<DeclarationGate> {
  const read = await readStudentState(call, createDeclarationSession(), assignmentId);
  return read.kind === "ok" ? declarationGateFrom(read.state) : read;
}

const NO_HELP: WireHelp = { received: false, entries: [] };
const NO_AI: WireAi = { use: null, declaredTools: [], attachments: [], externalAttachmentIds: [] };

/**
 * GR-98: a write that does not speak of the helper keeps the one the draft holds for the same entry. An entry that
 * carries the key `helper`, even as undefined, decides it itself.
 */
function keepHelpers(next: WireHelp, held: WireHelp | undefined): WireHelp {
  const entries = next.entries.map((entry, i) => {
    const before = held?.entries[i] as { kind: string; helper?: string } | undefined;
    return "helper" in entry || before?.helper === undefined || before.kind !== entry.kind ? entry : { ...entry, helper: before.helper };
  });
  return { received: next.received, entries };
}

type Change = {
  readonly ownWork?: boolean; readonly humanHelp?: WireHelp; readonly ai?: Partial<Omit<WireAi, "attachments">>; readonly confirm?: boolean;
  /** NF-3 PR-20: set only by the answer's own write; every other write keeps the answer the server holds. */
  readonly questionAnswer?: AnswerWrite;
};

/**
 * The answer a write carries when it does not change it: the held one, while it answers the
 * question the server asks now. Without an answer the field is left out, as before PR-20.
 */
export function heldAnswer(state: StudentState): AnswerWrite | undefined {
  const answer = state.questionAnswer ?? null;
  const question = state.teacherQuestion ?? null;
  if (answer === null || question === null || answer.questionId !== question.questionId) return undefined;
  return { questionId: answer.questionId, text: answer.text };
}

/** The conversation attachments a draft holds (the printouts travel as externalAttachmentIds). */
function conversationRefsOf(draft: StudentState["draft"]): PutBody["ai"]["attachments"] {
  return (draft?.ai.attachments ?? []).filter((a) => "conversationId" in a);
}

/**
 * The next whole draft on top of `state`, or null when the server gives nothing to write on
 * (no current form or revision, or the work is submitted). The change replaces only its parts;
 * the draft's conversation attachments are carried on unchanged (declaration-v3), and `recorded`
 * is not part of the body at all: the server keeps it. A held `reflection` is carried on as it is, because the
 * server drops the one a write leaves out; a server without the field gives none, so none is sent.
 */
export function nextDraft(state: StudentState, change: Change): PutBody | null {
  const form = state.currentForm;
  if (state.submitted || state.state === "bound" || form === null || state.currentRevision === null || state.currentRevision < 1) return null;
  const draft = state.draft;
  const help = keepHelpers(change.humanHelp ?? draft?.humanHelp ?? NO_HELP, draft?.humanHelp);
  const ai = { ...(draft?.ai ?? NO_AI), ...change.ai };
  const answer = change.questionAnswer !== undefined ? change.questionAnswer : heldAnswer(state);
  return {
    baseVersion: state.version,
    revision: state.currentRevision,
    form: { formId: form.formId, formVersion: form.formVersion, formSha256: form.formSha256 },
    ownWork: { confirmed: change.ownWork ?? draft?.ownWork.confirmed ?? false },
    humanHelp: { received: help.received, entries: help.entries },
    ai: { use: ai.use, declaredTools: ai.declaredTools, attachments: conversationRefsOf(draft), externalAttachmentIds: ai.externalAttachmentIds },
    confirm: change.confirm ?? false,
    ...(answer === undefined ? {} : { questionAnswer: answer }),
    ...(typeof state.reflection === "string" ? { reflection: state.reflection } : {}),
  };
}

/** declaration-v1, v2 and v3: at most this many external printouts in a draft (externalAttachmentIds maxItems). */
export const MAX_LINKED_PRINTOUTS = 10;

/**
 * The printouts a write links: the draft's, then every upload the server holds that the draft does
 * not name yet (also after a reload), then this view's newer ones, each once, within the limit.
 */
export function linkedUploads(state: StudentState, uploaded: readonly string[] = []): string[] {
  const held = state.uploads.map((u) => u.externalAttachmentId);
  return [...new Set([...(state.draft?.ai.externalAttachmentIds ?? []), ...held, ...uploaded])].slice(0, MAX_LINKED_PRINTOUTS);
}

type AttachedRef = { readonly conversationId: string; readonly throughSeq: number; readonly messagesSha256: string; readonly reason: string };

/** The server names no assistant to the teacher; the label is the generic one. */
const ASSISTANT_LABEL = "Asistent";

/**
 * One attached conversation of a confirmed declaration (teacher.declaration-conversation.get), as the
 * teacher reads it. Only what the student attached is asked for, so nothing else is reachable (D-41).
 * An answer for another conversation or another version than the one confirmed is not shown.
 */
async function readAttachedConversation(
  call: Call, target: DeclarationTarget, ref: AttachedRef, ordinal: number,
): Promise<TeacherConversation | { readonly kind: "unavailable" | "signedOut" }> {
  let result: ApiResult<"teacher.declaration-conversation.get">;
  try {
    result = await call("teacher.declaration-conversation.get", {
      params: { assignmentId: target.assignmentId, studentId: target.studentId, conversationId: ref.conversationId },
      query: undefined, body: undefined,
    });
  } catch {
    return { kind: "unavailable" };
  }
  if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
  const body = result.body;
  if (body.conversationId !== ref.conversationId || body.throughSeq !== ref.throughSeq || body.messagesSha256 !== ref.messagesSha256) {
    return { kind: "unavailable" };
  }
  return {
    conversationId: ref.conversationId,
    title: `Razgovor ${ordinal}`,
    reason: ref.reason === "student_added" ? "student_added" : "transfer",
    assistantName: ASSISTANT_LABEL,
    throughSeq: body.throughSeq,
    turns: body.messages.map((m) => ({ seq: m.seq, author: m.role === "student_paragraph" ? "student" : "assistant", text: m.content })),
  };
}

/** The file name a printout is shown under: the contract keeps no original name. */
export function printoutName(id: string, format: "application/pdf" | "text/plain"): string {
  return `${id}${format === "application/pdf" ? ".pdf" : ".txt"}`;
}

export type DraftWrite =
  | { readonly kind: "saved"; readonly state: StudentState }
  | { readonly kind: "conflict" | "signedOut" | "readOnly" | "rejected" | "unavailable" }
  | { readonly kind: "refused"; readonly code: string };

/**
 * One PUT of a whole draft on the version this view read; with nothing read there is nothing to
 * write on. A saved draft becomes the view's version. A version 409 is a conflict; other 409s keep
 * their code (`refused`).
 */
export async function writeDraft(call: Call, session: DeclarationSession, assignmentId: string, change: Change): Promise<DraftWrite> {
  const state = session.states.get(assignmentId);
  if (state === undefined) return { kind: "unavailable" };
  const uploaded = session.uploaded.get(assignmentId) ?? [];
  const body = nextDraft(state, { ...change, ai: { ...change.ai, externalAttachmentIds: linkedUploads(state, uploaded) } });
  if (body === null) return { kind: state.submitted || state.state === "bound" ? "readOnly" : "unavailable" };
  let result: ApiResult<typeof STUDENT_PUT>;
  try {
    result = await call(STUDENT_PUT, { params: { assignmentId }, query: undefined, body });
  } catch {
    return { kind: "unavailable" };
  }
  if (result.ok) {
    session.states.set(assignmentId, result.body);
    session.uploaded.delete(assignmentId);
    return { kind: "saved", state: result.body };
  }
  if (result.status === 401) return { kind: "signedOut" };
  if (result.status === 0 || result.status === 422) return { kind: "rejected" };
  if (result.status === 409) {
    if (VERSION_CONFLICTS.has(result.code)) return { kind: "conflict" };
    if (result.code === "already_submitted") return { kind: "readOnly" };
    return { kind: "refused", code: result.code };
  }
  return { kind: "unavailable" };
}

export type DeclarationTarget = { readonly assignmentId: string; readonly studentId: string };

/** Reads the current declaration only. A caller that just needs its status
 * must not open the attached conversations. */
export async function readTeacherDeclarationState(call: Call, target: DeclarationTarget, current: () => boolean) {
  const input = { params: { assignmentId: target.assignmentId, studentId: target.studentId }, query: undefined, body: undefined };
  let result: ApiResult<typeof TEACHER_GET> | ApiResult<typeof TEACHER_WITHHELD_GET>;
  const ended = { kind: "signedOut" } as const;
  const unavailable = { kind: "unavailable" } as const;
  if (!current()) return ended;
  try {
    result = await call(TEACHER_GET, input);
    if (!current()) return ended;
    // A server without the route answers 404 here, which reads as the 503 did.
    if (!result.ok && result.status === 503) {
      result = await call(TEACHER_WITHHELD_GET, input);
      if (!current()) return ended;
    }
  } catch {
    return current() ? unavailable : ended;
  }
  if (!result.ok) return result.status === 401 ? ended : unavailable;
  return { kind: "ok", body: result.body } as const;
}

export type DeclarationPortOptions = {
  /** Which student's declaration a teacher's submission id names; without it the teacher read is unavailable. */
  readonly teacherTarget?: (submissionId: string) => DeclarationTarget | null;
  /** Shared with the view's StatementPort, so both write on the version the view read. */
  readonly session?: DeclarationSession;
};

/** The real DeclarationPort over declaration-v1 (PIL-K-IZJAVA-PORT). */
export function createDeclarationPort(call: Call = createApi(), options: DeclarationPortOptions = {}): DeclarationPort {
  const session = options.session ?? createDeclarationSession();
  // A second confirmation while one is on its way gets the same answer, not a second PUT.
  const confirming = new Map<string, Promise<ConfirmResult>>();

  async function confirmOnce(assignmentId: string, attachments: readonly Attachment[]): Promise<ConfirmResult> {
    const draft = session.states.get(assignmentId)?.draft ?? null;
    const tools = draft?.ai.declaredTools ?? [];
    // The reviewed conversations are not sent from here: the draft keeps the ones the student attached.
    const use = draft?.ai.use ?? (tools.length > 0 || attachments.length > 0 ? "used" : "not_used");
    const write = await writeDraft(call, session, assignmentId, { ownWork: true, ai: { use }, confirm: true });
    switch (write.kind) {
      case "saved":
        return write.state.state === "confirmed" || write.state.state === "bound" ? { kind: "confirmed" } : { kind: "unavailable" };
      case "conflict":
      case "signedOut":
        return { kind: write.kind };
      case "refused":
        // The error body's conversationIds do not travel through createApi: every reviewed one is named.
        return write.code === "attachment_stale" ? { kind: "stale", conversationIds: attachments.map((a) => a.conversationId) } : { kind: "unavailable" };
      default:
        return { kind: "unavailable" };
    }
  }

  return {
    async readStudent(assignmentId) {
      const read = await readStudentState(call, session, assignmentId);
      if (read.kind !== "ok") return read;
      const ai = read.state.draft?.ai ?? read.state.payload?.ai ?? null;
      const uses = (ai?.declaredTools ?? []).map((t) => ({ purpose: t.purposeText, provider: t.toolLabel, phase: t.phaseText }));
      // The read carries no conversation text; the conversations come from the assistant's own route.
      if (uses.length === 0) return { kind: "no_use" };
      return { kind: "ready", uses, conversations: [] };
    },

    confirm(assignmentId, attachments) {
      const pending = confirming.get(assignmentId);
      if (pending !== undefined) return pending;
      const run = confirmOnce(assignmentId, attachments).finally(() => confirming.delete(assignmentId));
      confirming.set(assignmentId, run);
      return run;
    },

    async readTeacher(submissionId) {
      const target = options.teacherTarget?.(submissionId) ?? null;
      if (target === null) return { kind: "unavailable" };
      const result = await readTeacherDeclarationState(call, target, () => true);
      if (result.kind !== "ok") return result;
      // Present only when the server gives them, so a read without a question is what it was before PR-20.
      const asked = result.body.question ?? null;
      const answered = result.body.questionAnswer ?? null;
      const qa: TeacherQuestionPart = { ...(asked === null ? {} : { question: asked }), ...(answered === null ? {} : { answer: answered }) };
      if (result.body.state === "none") return { kind: "pending", ...qa };
      if (result.body.state === "withheld") {
        const { ai } = result.body.payload;
        const files = ai.attachments.filter((a) => a.reason === "external_upload").length;
        return {
          ...qa,
          kind: "withheld",
          used: ai.use === "used",
          uses: ai.declaredTools.map((t) => ({ purpose: t.purposeText, provider: t.toolLabel, phase: t.phaseText })),
          conversations: ai.attachments.length - files,
          files,
        };
      }
      const payload = result.body.payload;
      if (payload.ai.use === "not_used") return { kind: "no_use", confirmedAt: payload.confirmedAt, ...qa };
      // The attached conversations, each in the version the student confirmed (D-41). A read that
      // fails or answers another version is said, never a shorter list.
      const refs = payload.ai.attachments.flatMap((a) => ("conversationId" in a ? [a] : []));
      const reads = await Promise.all(refs.map((ref, i) => readAttachedConversation(call, target, ref, i + 1)));
      const conversations: TeacherConversation[] = [];
      for (const read of reads) {
        if ("kind" in read) return { kind: read.kind };
        conversations.push(read);
      }
      return {
        ...qa,
        kind: "ready",
        confirmedAt: payload.confirmedAt,
        // The payload does not say whether the assistant was allowed; nothing is claimed off.
        assistantAllowed: true,
        uses: payload.ai.declaredTools.map((t) => ({ purpose: t.purposeText, provider: t.toolLabel, phase: t.phaseText })),
        transfers: [],
        conversations,
        external: payload.ai.attachments.flatMap((a) => ("externalAttachmentId" in a ? [{ id: a.externalAttachmentId, title: printoutName(a.externalAttachmentId, a.format) }] : [])),
      };
    },
  };
}
