// PIL-K-IZJAVA: the declaration step on declaration-v1, through src/client only. Both halves of the
// step (the AI part and StudentStatement) are the two ports of one session, so they write on one
// version; one refresh reads the declaration once for both, so both show the same version and
// neither writes on a version the other has already replaced (no 409 between them).
//
// F4-PRE-R02: the step reads the student's Asistent conversations and attaches them on declaration-v2
// (Institution_server#890). The extract has student.declaration-second.*, so every read and write of the
// step goes through v2, and each write keeps the attachments the server holds (the v1 draft builder sends
// none). Only a client that rejects v2 without a request (client_rejected) falls back to v1 and offers no
// attaching.
import { createApi, type ApiOperationId, type Input } from "../../../../../../../src/client/api.ts";
import { secondCall } from "./second-call";
import {
  conversationRef, readConversationMessages, readConversations, readSecond, withRef,
  type ConversationRef, type ConversationsRead,
} from "../../../../../../../src/client/declaration-attachments.ts";
import {
  createDeclarationPort, createDeclarationSession, declarationGateFrom, STUDENT_GET, STUDENT_PUT, writeDraft, type ConfirmResult, type StudentDeclarationRead,
} from "../../../../../../../src/client/declaration.ts";
import { createStatementPort, type StatementPort, type StatementRead } from "../../../../../../../src/client/statement.ts";
import { writeOutcome } from "../../../shared/actions/write-outcome";
import { statementMessages } from "../../statement/messages.hr";
import { dateOf } from "../submit/model";
import { declarationStepText as t } from "./messages.hr";
import type { Chat, ChatEntry, DeclarationRead, Declared } from "./model";

type Call = ReturnType<typeof createApi>;

/** What one refresh of the step read: both halves of one answer of the server. */
export type StepRead =
  | { readonly kind: "signedOut" }
  | {
      readonly kind: "read";
      readonly view: DeclarationRead;
      readonly statement: StatementRead;
      /** The server holds a confirmed (or bound) declaration. */
      readonly confirmed: boolean;
      /** A waived declaration must never be mirrored as a confirmation. */
      readonly notRequired?: boolean;
      /** When the server holds the confirmation (R-32 "Potvrđena ..."); null or absent when it carries no time. */
      readonly confirmedAt?: string | null;
    };

/**
 * How a confirmation ended. `technical`: nothing was sent (nothing read to write on, or the client
 * rejected the body); `refused`: the server answered and did not accept it; `unconfirmed`: it was sent
 * and no usable answer came back, so the server may hold it. None of them opens "Dalje": only a
 * confirmation the server holds does.
 */
export type ConfirmOutcome = "saved" | "conflict" | "stale" | "signedOut" | "refused" | "technical" | "unconfirmed";

/** F4-PRE-R02: how attaching or taking off one conversation ended. */
export type AttachOutcome = "saved" | "conflict" | "stale" | "signedOut" | "unavailable";
/** The same, told apart when the change was sent and no answer says whether it was written. */
export type AttachChange = AttachOutcome | "unconfirmed";

export type StepPorts = {
  /** StudentStatement's port: its writes go on the version the step read. */
  readonly statement: StatementPort;
  read(assignmentId: string): Promise<StepRead>;
  confirm(assignmentId: string): Promise<ConfirmOutcome>;
  /** F4-PRE-R02: the messages of one conversation for PD-2; null when they cannot be read. */
  chat?(conversationId: string): Promise<readonly ChatEntry[] | null>;
  /** F4-PRE-R02: attach (`true`) or take off one conversation, on the version the step read. */
  attach?(assignmentId: string, conversationId: string, on: boolean): Promise<AttachOutcome>;
  /** The same write for the step, which also says when it is not known whether it was written. */
  attachChange?(assignmentId: string, conversationId: string, on: boolean): Promise<AttachChange>;
};

/** How the last PUT was answered; null when none was sent. */
type PutAnswer = { readonly ok: boolean; readonly status: number; readonly code: string };
/** A PUT on its way: until it is answered nobody knows whether the server wrote it. */
const NO_ANSWER: PutAnswer = { ok: false, status: 0, code: "unexpected" };

type Answer = { readonly ok: boolean; readonly status?: number; readonly code?: string; readonly body?: Parameters<typeof declarationGateFrom>[0] };
type StepInput = { readonly params: { readonly assignmentId: string }; readonly query?: undefined; readonly body?: unknown };

/** The step's ports over `call` (createApi by default). */
export function createStepPorts(call: Call = createApi()): StepPorts {
  // The v2 operations go through the narrow SecondCall shape of declaration-attachments.
  const second = secondCall(call);
  // Whether the client knows declaration-v2: unknown until the first read tries it. Since WEB-IZJAVA-V2
  // the extract has it, so `unsupported` is only a stale extract: the step then says unavailable.
  let onSecond: boolean | null = null;
  // The refs the server holds, by assignment, from the last v2 answer.
  const refs = new Map<string, readonly ConversationRef[]>();
  // The refs the next write sends instead of the held ones (attaching), and only that write.
  let pending: readonly ConversationRef[] | null = null;
  // The GET of the refresh that is running: both halves get this one answer.
  let held: Promise<Answer> | null = null;
  // The answers of the confirming PUT (confirm: true) and of the attaching one. At most one of each at a time.
  let confirmPut: PutAnswer | null = null;
  let attachPut: PutAnswer | null = null;

  async function getDeclaration(assignmentId: string): Promise<Answer> {
    if (onSecond !== false) {
      const read = await readSecond(second, assignmentId);
      if (read.kind !== "unsupported") {
        onSecond = true;
        if (read.kind === "ready") {
          refs.set(assignmentId, read.refs);
          return { ok: true, status: 200, body: read.body as Answer["body"] };
        }
        return { ok: false, status: read.kind === "signedOut" ? 401 : 0, code: read.kind };
      }
      onSecond = false;
    }
    // A stale extract without declaration-v2: nothing is sent, the step says it cannot read.
    return { ok: false, status: 0, code: "unsupported" };
  }

  async function put(input: StepInput): Promise<Answer> {
    if (onSecond !== true) return { ok: false, status: 0, code: "unsupported" };
    const assignmentId = input.params.assignmentId;
    const body = input.body as { readonly ai: Record<string, unknown> };
    const attachments = pending ?? refs.get(assignmentId) ?? [];
    const answer = await second("student.declaration-second.put", { ...input, query: undefined, body: { ...body, ai: { ...body.ai, attachments } } });
    if (answer.ok) refs.set(assignmentId, attachments);
    return answer as Answer;
  }

  const shared = (async (op: ApiOperationId, input: Input<ApiOperationId>) => {
    if (op === STUDENT_GET) return held ?? getDeclaration((input as StepInput).params.assignmentId);
    if (op !== STUDENT_PUT) return call(op, input);
    const confirming = (input.body as { confirm?: boolean } | undefined)?.confirm === true;
    if (!confirming && pending === null) return put(input as StepInput);
    const note = (answer: PutAnswer) => { if (confirming) confirmPut = answer; else attachPut = answer; };
    if (onSecond === true) note(NO_ANSWER);
    const result = await put(input as StepInput);
    if (onSecond === true) note({ ok: result.ok, status: result.status ?? 0, code: result.code ?? "" });
    return result;
  }) as unknown as Call;
  const session = createDeclarationSession();
  const declaration = createDeclarationPort(shared, { session });
  const statement = createStatementPort(shared, { session });

  const ports: StepPorts = {
    statement,

    async read(assignmentId) {
      const own = getDeclaration(assignmentId);
      held = own;
      try {
        const [student, read, answer, list] = await Promise.all([
          declaration.readStudent(assignmentId), statement.read(assignmentId), own.catch((): Answer => ({ ok: false })),
          readConversations(call, assignmentId),
        ]);
        if (student.kind === "signedOut" || read.kind === "signedOut") return { kind: "signedOut" };
        const state = answer.ok ? answer.body?.state : undefined;
        const notRequired = answer.ok && !!answer.body && declarationGateFrom(answer.body).kind === "not_required";
        const attached = onSecond === true && answer.ok ? refs.get(assignmentId) ?? null : null;
        return { kind: "read", view: viewOf(student, read, chatsOf(list, attached)), statement: read, notRequired, confirmed: state === "confirmed" || state === "bound", confirmedAt: answer.body?.payload?.confirmedAt ?? null };
      } finally {
        if (held === own) held = null;
      }
    },

    async confirm(assignmentId) {
      confirmPut = null;
      const result = await declaration.confirm(assignmentId, []);
      return outcomeOf(result, confirmPut);
    },

    async chat(conversationId) {
      const messages = await readConversationMessages(call, conversationId);
      return messages === null ? null : messages.map((m) => ({
        who: m.role === "student_paragraph" ? "you" : "ai", time: dateOf(m.createdAt).time, text: m.content,
      }));
    },

    async attach(assignmentId, conversationId, on) {
      const outcome = await attachChange(assignmentId, conversationId, on);
      return outcome === "unconfirmed" ? "unavailable" : outcome;
    },
    attachChange,
  };
  return ports;

  async function attachChange(assignmentId: string, conversationId: string, on: boolean): Promise<AttachChange> {
    if (onSecond !== true) return "unavailable";
    let ref: ConversationRef | null = null;
    if (on) {
      const messages = await readConversationMessages(call, conversationId);
      ref = messages === null ? null : await conversationRef(conversationId, messages);
      if (ref === null) return "unavailable";
    }
    pending = withRef(refs.get(assignmentId) ?? [], conversationId, ref);
    attachPut = null;
    try {
      const write = await writeDraft(shared, session, assignmentId, {});
      switch (write.kind) {
        case "saved": return "saved";
        case "conflict":
        case "signedOut":
          return write.kind;
        case "refused": return write.code === "attachment_stale" ? "stale" : "unavailable";
        default: return neverAnswered(attachPut) ? "unconfirmed" : "unavailable";
      }
    } finally {
      pending = null;
    }
  }
}

/** Sent, and no answer says whether it was written. */
const neverAnswered = (put: PutAnswer | null) => put !== null && writeOutcome(put).kind === "unconfirmed";

export function outcomeOf(result: ConfirmResult, put: PutAnswer | null): ConfirmOutcome {
  switch (result.kind) {
    case "confirmed": return "saved";
    case "conflict":
    case "stale":
    case "signedOut":
      return result.kind;
    case "unavailable":
      if (neverAnswered(put)) return "unconfirmed";
      return put === null || put.status === 0 ? "technical" : "refused";
  }
}

/**
 * F4-PRE-R02: the conversations as PD-2 chats, numbered oldest first. Their messages are read when one
 * is opened. `attached` null: the attachments cannot be read, so none is shown as attached or not.
 * Before a write the server names no conversation as required (a 409 does), so none is marked required.
 */
export function chatsOf(list: ConversationsRead, attached: readonly ConversationRef[] | null): readonly Chat[] | null {
  if (list.kind !== "ready") return null;
  const ids = attached === null ? null : new Set(attached.map((r) => r.conversationId));
  return list.conversations.map((c, i) => ({
    n: i + 1, date: dateOf(c.createdAt).date, required: false, entries: [], conversationId: c.conversationId,
    attached: ids === null ? null : ids.has(c.conversationId),
  }));
}

const joined = (parts: readonly string[]) => parts.filter((p) => p !== "").join(", ");

/**
 * The step's view of the two halves. The server's read carries no record of transfers (declaration-v1
 * and v2 keep `ai.recorded` empty), so that block is empty; the conversations come from the assistant's
 * own route (`chats`, null when that read failed). The teacher's question travels in the statement half
 * and is shown by TeacherQuestion (NF-3 PR-20), not here. The declared part is what the draft or the
 * bound declaration holds, and null when there is neither.
 */
export function viewOf(student: StudentDeclarationRead, statement: StatementRead, chats: readonly Chat[] | null = []): DeclarationRead {
  if (statement.kind !== "ready" || (student.kind !== "ready" && student.kind !== "no_use" && student.kind !== "ai_disabled")) return { kind: "error" };
  const help = statement.humanHelp;
  let declared: Declared | null = null;
  if (help !== null) {
    const uses = student.kind === "ready" ? student.uses : [];
    declared = {
      form: uses.length > 0 ? "used" : "no_use",
      tools: joined(uses.map((u) => u.provider)) || t.noTools,
      purpose: joined(uses.map((u) => u.purpose)) || t.noValue,
      phase: joined(uses.map((u) => u.phase)) || t.noValue,
      humanHelp: help.kind === "none"
        ? { kind: "none", text: statementMessages.helpKinds.none }
        : { kind: "other", text: `${statementMessages.helpKinds[help.kind]}: ${help.text}` },
    };
  }
  return { kind: "ready", recorded: [], declared, chats: chats ?? [], question: null, ...(chats === null ? { chatsUnavailable: true } : {}) };
}
