// ED-10 (NF2-P10, ASIST-1..9): asking the Asistent and reading back what Ductura recorded.
// student.assistant-request.post asks (with an Idempotency-Key, so a retry after a lost answer is the
// same request); student.assistant-conversation.get reads a conversation, oldest message first.
// F4-EDI-R04: availability, today's request count and the conversation list are read from the server too.
import type { RecordTransfer } from "./proofread-insert";
import { assistantRequestCall, createApi, responseMatches, type AssistantRequestTransport } from "../../../../../../src/client/api.ts";
import type { AiPurpose } from "../../../../../../src/components/teacher/assignment-create.ts";

/**
 * The server keeps a purpose catalogue version per assignment and refuses a request on another version.
 * No route the student reads returns it yet, and every assignment is created on version 1
 * (Institution_server server/database/institution-assignments.ts:57), so the card asks on version 1.
 */
export const PURPOSE_CATALOG_VERSION = 1;

/** Purposes the card offers: those the notice allows, without transcription, which needs a faculty switch. */
export function askablePurposes(allowed: readonly string[]): AiPurpose[] {
  const order: readonly AiPurpose[] = ["formatting", "proofreading", "literature_search", "translation"];
  return order.filter((key) => allowed.includes(key));
}

/** ED-D-SVRHE-PREKIDACI: one card of the purpose grid; `why` is the teacher's reason beside a purpose the assignment does not allow. */
export type PurposeCard = { readonly key: AiPurpose; readonly askable: boolean; readonly why?: string };

/** The prototype's order of the cards (assist.js P): Lektura, Prijevod, Traženje literature, Formatiranje, Transkripcija. */
const CARD_ORDER: readonly AiPurpose[] = ["proofreading", "translation", "literature_search", "formatting", "transcription"];

/**
 * The prototype's purpose grid (assist.js `btn`): allowed purposes first, the ones that can be asked before the one
 * that cannot yet (transcription, shown as "uskoro"); the purposes the assignment does not allow go under
 * "Nije uključeno za ovaj zadatak", each with the teacher's reason when there is one.
 */
export function purposeCards(allowed: readonly string[], reasons: Readonly<Record<string, string>>): { on: PurposeCard[]; off: PurposeCard[] } {
  const askable = askablePurposes(allowed);
  const on = CARD_ORDER.filter((key) => allowed.includes(key))
    .map((key) => ({ key, askable: askable.includes(key) }))
    .sort((a, b) => Number(b.askable) - Number(a.askable));
  const off = CARD_ORDER.filter((key) => !allowed.includes(key)).map((key) => {
    const why = reasons[key]?.trim();
    return why ? { key, askable: false, why } : { key, askable: false };
  });
  return { on, off };
}

/** The teacher's reasons (`aiPurposeReasons`, SRV#1317) in a notice view; only string values count, anything else is no reason. */
export function purposeReasonsOf(view: object | null): Readonly<Record<string, string>> {
  if (view === null || !("aiPurposeReasons" in view)) return {};
  const raw: unknown = view.aiPurposeReasons;
  if (raw === null || typeof raw !== "object") return {};
  return Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/**
 * F4-EDI-R08 (ASIST-4): "samo sažimanje". `student.notice.get` carries `aiSummaryOnly` (optional); only a literal
 * `true` counts, a missing or malformed value is the ordinary Asistent.
 */
export function summaryOnlyOf(view: object | null): boolean {
  return view !== null && "aiSummaryOnly" in view && view.aiSummaryOnly === true;
}

/** ASIST-4: the least words the text to summarise may have. */
export const SUMMARY_MIN_WORDS = 8;

export function wordCount(text: string): number {
  const trimmed = text.trim();
  return trimmed === "" ? 0 : trimmed.split(/\s+/u).length;
}

/**
 * Assumption (open question, paritet-nastavnik-2 no. 1): the purpose catalogue has no summarising key, and the
 * teacher form calls the setting "Samo sažimanje literature", so the request goes under `literature_search`;
 * the server still decides (purpose_not_allowed is shown as the card's own banner).
 */
export const SUMMARY_PURPOSE: AiPurpose = "literature_search";

export type AskInput = {
  readonly assignmentId: string;
  readonly conversationId: string | null;
  readonly purposeKey: AiPurpose;
  readonly paragraph: string;
};

export type AskOutcome =
  | { kind: "answered"; conversationId: string }
  /** Settled without an answer; a retry needs a new key. conversationId when the question was recorded. */
  | { kind: "failed" | "busy" | "purpose" | "forbidden" | "disabled" | "limit"; conversationId: string | null }
  /** Nothing is known to have happened: a retry repeats the same key. */
  | { kind: "unavailable" }
  | { kind: "signedOut" };

export type Message = {
  /** The message's id on the server; an answer's is the `responseId` of a transfer from it. */
  readonly id?: string;
  readonly seq: number;
  readonly role: "you" | "assistant";
  readonly text: string;
  readonly at: string;
};

export type ConversationRead =
  | { kind: "ok"; messages: readonly Message[] }
  | { kind: "signedOut" | "unavailable" };

/** What the server says about the Asistent for one assignment (student.assignment-assistant.get). */
export type AvailabilityRead = { kind: "ok"; enabled: boolean } | { kind: "signedOut" | "notFound" | "unavailable" };
/** The day's request count (student.assignment-assistant-requests.get); limit null = no limit set. */
export type RemainingRead = { kind: "ok"; limit: number | null; used: number } | { kind: "signedOut" | "notFound" | "unavailable" };
/** The student's conversations on the assignment (student.assistant-conversations.get), oldest first. */
export type ConversationsRead = { kind: "ok"; conversations: readonly Kept[] } | { kind: "signedOut" | "notFound" | "unavailable" };

export interface AssistantPort {
  ask(input: AskInput, key: string): Promise<AskOutcome>;
  read(conversationId: string): Promise<ConversationRead>;
  availability(assignmentId: string): Promise<AvailabilityRead>;
  remaining(assignmentId: string): Promise<RemainingRead>;
  conversations(assignmentId: string): Promise<ConversationsRead>;
}

/** Requests still allowed today; null when the server sets no limit. */
export function requestsLeft(r: Extract<RemainingRead, { kind: "ok" }>): number | null {
  return r.limit === null ? null : Math.max(0, r.limit - r.used);
}

/** The server list is the record; a conversation only this device knows (just asked) is kept after it. */
export function mergeConversations(server: readonly Kept[], local: readonly Kept[]): Kept[] {
  const ids = new Set(server.map((k) => k.id));
  return [...server, ...local.filter((k) => !ids.has(k.id))].slice(-SHOWN);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SETTLED: Readonly<Record<string, Exclude<AskOutcome["kind"], "answered" | "unavailable" | "signedOut">>> = {
  provider_failed: "failed",
  request_outcome_unknown: "failed",
  idempotency_conflict: "failed",
  in_progress: "busy",
  purpose_not_allowed: "purpose",
  forbidden: "forbidden",
  ai_disabled: "disabled",
  budget_exceeded: "limit",
};

type RequestBody =
  | { outcome: "completed"; conversationId: string }
  | { outcome: string; conversationId: string | null };

export function createAssistantPort(
  send: AssistantRequestTransport = assistantRequestCall(),
  call = createApi(),
): AssistantPort {
  return {
    async ask(input, key) {
      try {
        const res = await send({ ...input, purposeCatalogVersion: PURPOSE_CATALOG_VERSION }, key);
        if (res.status === 401) return { kind: "signedOut" };
        if (res.status === 422 || res.status === 428) return { kind: "failed", conversationId: null };
        if (res.status !== 200 || !res.headers.get("content-type")?.startsWith("application/json")) return { kind: "unavailable" };
        const bytes = await res.arrayBuffer();
        const body: unknown = JSON.parse(new TextDecoder().decode(bytes));
        if (!responseMatches("student.assistant-request.post", 200, body, bytes.byteLength)) return { kind: "unavailable" };
        const answer = body as RequestBody;
        if (answer.outcome === "completed" && answer.conversationId !== null) return { kind: "answered", conversationId: answer.conversationId };
        return { kind: SETTLED[answer.outcome] ?? "failed", conversationId: answer.conversationId };
      } catch {
        return { kind: "unavailable" };
      }
    },

    async read(conversationId) {
      if (!UUID.test(conversationId)) return { kind: "unavailable" };
      try {
        const result = await call("student.assistant-conversation.get", { params: { conversationId }, query: undefined, body: undefined });
        if (!result.ok) return { kind: result.status === 401 ? "signedOut" : "unavailable" };
        return {
          kind: "ok",
          messages: result.body.messages.map((m) => ({
            id: m.id,
            seq: m.seq,
            role: m.role === "student_paragraph" ? "you" : "assistant",
            text: m.content,
            at: m.createdAt,
          })),
        };
      } catch {
        return { kind: "unavailable" };
      }
    },

    async availability(assignmentId) {
      try {
        const r = await call("student.assignment-assistant.get", { params: { assignmentId }, query: undefined, body: undefined });
        if (r.ok) return { kind: "ok", enabled: r.body.assistantEnabled };
        return { kind: r.status === 401 ? "signedOut" : r.status === 404 ? "notFound" : "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },

    async remaining(assignmentId) {
      try {
        const r = await call("student.assignment-assistant-requests.get", { params: { assignmentId }, query: undefined, body: undefined });
        if (r.ok) return { kind: "ok", limit: r.body.limit, used: r.body.used };
        return { kind: r.status === 401 ? "signedOut" : r.status === 404 ? "notFound" : "unavailable" };
      } catch {
        return { kind: "unavailable" };
      }
    },

    async conversations(assignmentId) {
      try {
        const r = await call("student.assistant-conversations.get", { params: { assignmentId }, query: undefined, body: undefined });
        if (!r.ok) return { kind: r.status === 401 ? "signedOut" : r.status === 404 ? "notFound" : "unavailable" };
        const sorted = [...r.body.conversations].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
        return { kind: "ok", conversations: sorted.map((c) => ({ id: c.conversationId, purposeKey: c.purposeKey })) };
      } catch {
        return { kind: "unavailable" };
      }
    },
  };
}

/**
 * ED-D-VEZA: records that a part of an answer goes into the work (`work.ai-transfer.post`): the server checks the
 * text is an exact, contiguous part of the answer and gives the link the evidence carries. Null when it does not.
 */
export function transferRecorder(documentId: string, call = createApi()): RecordTransfer {
  return async (responseId, text) => {
    try {
      const r = await call("work.ai-transfer.post", { params: { documentId }, query: undefined, body: { responseId, text } });
      return r.ok ? { aiTransferId: r.body.aiTransferId, aiTransferSha256: r.body.aiTransferSha256 } : null;
    } catch {
      return null;
    }
  };
}

/** One recorded question and its answer, if the Asistent gave one. */
export type Exchange = { readonly question: Message; readonly answer: Message | null };

export function exchangesOf(messages: readonly Message[]): Exchange[] {
  const out: Exchange[] = [];
  for (const m of [...messages].sort((a, b) => a.seq - b.seq)) {
    if (m.role === "you") out.push({ question: m, answer: null });
    else if (out.length > 0 && out[out.length - 1]!.answer === null) out[out.length - 1] = { ...out[out.length - 1]!, answer: m };
  }
  return out;
}

export function titleOf(messages: readonly Message[]): string {
  const first = messages.find((m) => m.role === "you")?.text.replace(/\s+/g, " ").trim() ?? "";
  return first.length > 48 ? `${first.slice(0, 48)}…` : first;
}

export function clockOf(iso: string): string {
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? new Date(ms).toLocaleTimeString("hr-HR", { hour: "2-digit", minute: "2-digit" }) : "";
}

/**
 * Conversation ids of an assignment, newest last. The server lists them (student.assistant-conversations.get);
 * this device also keeps the ones it started, as the fallback while that list cannot be read. The messages
 * always come from the server.
 */
export type Kept = { readonly id: string; readonly purposeKey: string };

/** How many conversations the card keeps and reads: each one shown is also read, so none waits for ever. */
export const SHOWN = 10;

type Store = Pick<Storage, "getItem" | "setItem">;
// Under the person's journal scope: another person signed in on this device never sees these conversations.
const keyOf = (scope: string, assignmentId: string) => `ductura.asistent.razgovori.${scope}.${assignmentId}`;

function storage(): Store | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function keptConversations(scope: string, assignmentId: string, store: Store | null = storage()): Kept[] {
  try {
    const raw: unknown = JSON.parse(store?.getItem(keyOf(scope, assignmentId)) ?? "[]");
    if (!Array.isArray(raw)) return [];
    return raw.filter((k): k is Kept =>
      typeof k === "object" && k !== null && typeof k.id === "string" && UUID.test(k.id) && typeof k.purposeKey === "string");
  } catch {
    return [];
  }
}

/**
 * Adds a conversation to the list the card holds. The held list is the source: storage is only a
 * best-effort copy, so blocked or full storage never drops a conversation already on the card.
 */
export function keepConversation(scope: string, assignmentId: string, kept: Kept, store: Store | null = storage(), held?: readonly Kept[]): Kept[] {
  const list = held ? [...held] : keptConversations(scope, assignmentId, store);
  if (list.some((k) => k.id === kept.id)) return list;
  const next = [...list, kept].slice(-SHOWN);
  try {
    store?.setItem(keyOf(scope, assignmentId), JSON.stringify(next));
  } catch {
    // Storage full or blocked: the conversation stays on the server and in this view.
  }
  return next;
}

/**
 * What the card holds for one person and assignment while the page lives. On a narrow screen the card
 * sits in a drawer that unmounts when closed; this keeps the draft, the open conversation and the key
 * of an unresolved request, so reopening continues instead of starting over. Never written to storage.
 */
export type HeldChat = {
  kept: readonly Kept[] | null;
  current: string | null;
  purpose: string;
  draft: string;
  pendingKey: string | null;
};

const held = new Map<string, HeldChat>();

export function heldChat(scope: string, assignmentId: string): HeldChat {
  const key = `${scope}.${assignmentId}`;
  let slot = held.get(key);
  if (slot === undefined) {
    slot = { kept: null, current: null, purpose: "", draft: "", pendingKey: null };
    held.set(key, slot);
  }
  return slot;
}

export function newKey(): string {
  return globalThis.crypto.randomUUID();
}
