// Q-10 (NF-3 PR-4): the view names no provider and no model, only "Asistent".
// The view's model of E-9 "Izjava" and PD-2 "Razgovor N" (WEB-2107). The host reads it from
// declaration-v1 through step-ports.ts (PIL-K-IZJAVA); only tests and the catalogue pass a fake.
import { chatDialogText, declarationStepText } from "./messages.hr";
import type { DeclarationWords } from "./words";

/** The words of the interface language; Croatian when the caller passes none. */
type Words = Pick<DeclarationWords, "step" | "chat">;
const HR: Words = { step: declarationStepText, chat: chatDialogText };

export type RecordedItem =
  | { readonly kind: "transfer"; readonly at: string; readonly target: string }
  | { readonly kind: "chat"; readonly date: string };

export type ChatEntry = {
  readonly who: "you" | "ai" | "transfer";
  readonly time: string;
  readonly text: string;
};

export type Chat = {
  readonly n: number;
  readonly date: string;
  /** Text from it entered the work: it cannot be left out. */
  readonly required: boolean;
  readonly entries: readonly ChatEntry[];
  /** F4-PRE-R02: the server's conversation; absent on the catalogue's fake chats. */
  readonly conversationId?: string;
  /** Whether the declaration's draft attaches it; null when the attachments cannot be read (nothing is offered). */
  readonly attached?: boolean | null;
  /** Its messages could not be read when it was opened. */
  readonly unreadable?: boolean;
};

export type FormChoice = "no_use" | "used";

/** OD-12: the human help is a closed kind with a free text. */
export type Declared = {
  readonly form: FormChoice;
  readonly tools: string;
  readonly purpose: string;
  readonly phase: string;
  readonly humanHelp: { readonly kind: "none" | "colleague" | "other"; readonly text: string };
};

export type DeclarationRead =
  | { readonly kind: "loading" }
  | { readonly kind: "error" }
  | {
      readonly kind: "ready";
      readonly recorded: readonly RecordedItem[];
      readonly declared: Declared | null;
      readonly chats: readonly Chat[];
      /** The teacher's question; null when the teacher asked none. */
      readonly question: string | null;
      /** F4-PRE-R02: the list of conversations could not be read, so "none" is not claimed. */
      readonly chatsUnavailable?: boolean;
    };

/** F4-PRE-R02: how many conversations the draft attaches; null when unknown. */
export function attachedOf(chats: readonly Chat[]): number | null {
  if (chats.some((c) => c.attached === null || c.attached === undefined)) return null;
  return chats.filter((c) => c.attached === true).length;
}

export type DeclarationReader = (assignmentId: string) => Promise<DeclarationRead>;

/** What the page shows: the work's state first, then what was read. */
export type StepView = "notStarted" | "submitted" | "loading" | "error" | "empty" | "full";

export function stepView(workState: string, read: DeclarationRead): StepView {
  if (workState === "not_started") return "notStarted";
  if (workState === "submitted") return "submitted";
  if (read.kind !== "ready") return read.kind;
  return read.recorded.length === 0 && read.chats.length === 0 ? "empty" : "full";
}

/**
 * F4-PRE-R06 (R-34): the "Obrazac izjave" menu only serves the mismatch line against what Ductura recorded.
 * While the server fills no `recorded` block, the menu would change nothing, so it is not shown; the
 * conversations alone do not bring it back.
 */
export function formMenuShown(recorded: readonly RecordedItem[]): boolean {
  return recorded.length > 0;
}

/** The transfer the record holds, which the "no use" form contradicts. */
export function mismatchTarget(recorded: readonly RecordedItem[], form: FormChoice): string | null {
  if (form !== "no_use") return null;
  const transfer = recorded.find((item) => item.kind === "transfer");
  return transfer?.kind === "transfer" ? transfer.target : null;
}

export function mismatchText(target: string, words: Words = HR): string {
  return words.step.mismatch.replace("{target}", target);
}

export function chatTitle(chat: Pick<Chat, "n" | "date">, words: Words = HR): string {
  return words.chat.title.replace("{n}", String(chat.n)).replace("{date}", chat.date);
}

export function entryLabel(entry: ChatEntry, words: Words = HR): string {
  const chatDialogText = words.chat;
  const who = entry.who === "you" ? chatDialogText.you
    : entry.who === "ai" ? chatDialogText.ai
      : chatDialogText.transfer;
  return `${who}, ${entry.time}`;
}

/**
 * Where the confirmation stands: `saved` only once the server holds it (step-ports.ts); `reopened`
 * when the server dropped a held confirmation because the declaration changed.
 */
export type ConfirmState = "none" | "sending" | "saved" | "reopened" | "conflict" | "stale" | "refused" | "technical" | "unconfirmed";

/** An optional declaration needs no confirmation, but a voluntary write must finish first. */
export function canProceed(view: StepView, confirm: ConfirmState, optional = false): boolean {
  return (optional ? confirm !== "sending" : confirm === "saved") && (view === "full" || view === "empty");
}

/** The student may confirm only what they declared themselves: a declaration the server read, filled, not yet confirmed. */
export function canConfirm(view: StepView, read: DeclarationRead, confirm: ConfirmState): boolean {
  return (view === "full" || view === "empty") && read.kind === "ready" && read.declared !== null && confirm !== "sending" && confirm !== "saved";
}

/** The line under the confirmation for each state; null when there is nothing to say. */
export function confirmLine(confirm: ConfirmState, words: Words = HR): { readonly role: "status" | "alert"; readonly text: string } | null {
  const t = words.step;
  switch (confirm) {
    case "none": return null;
    case "saved": return { role: "status", text: t.confirmSaved };
    case "sending": return { role: "status", text: t.confirming };
    case "reopened": return { role: "status", text: t.reopened };
    case "conflict": return { role: "alert", text: t.conflict };
    case "stale": return { role: "alert", text: t.stale };
    case "refused": return { role: "alert", text: t.confirmRefused };
    case "unconfirmed": return { role: "alert", text: t.confirmUnconfirmed };
    case "technical": return { role: "alert", text: t.confirmTechnical };
  }
}

export function recordedLine(item: RecordedItem, words: Words = HR): { readonly line: string; readonly who: string } {
  const t = words.step;
  return item.kind === "transfer"
    ? { line: t.transferLine.replace("{at}", item.at), who: t.transferWho.replace("{target}", item.target) }
    : { line: t.chatLine.replace("{date}", item.date), who: t.chatWho };
}
