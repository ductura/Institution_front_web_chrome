// ARH-E6 (D-34): while the student allows direct edits, the student's own editor applies the teacher's
// waiting edits by itself. The teacher never writes into the work: each edit is a suggestion, and it is
// applied through the same decision as "Prihvati" (decideSuggestion), one at a time, oldest first.
//
// - The setting is read before the editor is held and once more right before the acceptance is sent.
//   Anything but a read "direct" sends nothing and the suggestion stays an ordinary card.
// - Nothing starts while the student writes, composes or drags a selection, nor within a short pause after
//   it; a key pressed while the editor is being held withdraws an acceptance that was not sent yet.
// - An acceptance is sent at most once for a suggestion in this open editor. Whatever its answer, the next
//   step starts from a newly read list.
// - A suggestion the student rejected in this open editor is never applied by itself, whatever became of the
//   rejection. Accepting it by hand still works.
// - An attempt that failed before anything was sent makes only that suggestion wait; the newer ones go on.
// - Whether an edit entered the text is told by its own transaction, whoever accepted it: after a lost answer
//   the student may still accept the same suggestion by hand.
import { SUGGESTION_ACCEPT_META, planAcceptance, type AcceptMeta, type ActionOutcome, type Suggestion } from "../../../../../../src/components/editor/suggestions/index.ts";
import type { HostSectionContext } from "../../../../../../src/components/editor/EditorPageWork.tsx";
import type { DirectEditRead } from "../../shared/direct-edit-setting/model";

type Editor = NonNullable<HostSectionContext["editor"]>;

/**
 * Whether the student's editor applies the teacher's suggestions by itself. The student's setting already works,
 * so with `true` waiting suggestions would enter works at once; it is turned on by a separate decision. While it is
 * `false`, CommentsHost never starts `autoApply`: a suggestion stays a card with "Prihvati" and "Odbij".
 */
export const TEACHER_SUGGESTION_AUTO_APPLY = false;

/** How long the student has not written before an edit may be applied. */
export const WRITING_PAUSE_MS = 2_000;
/** How long one suggestion waits after an attempt that ended before anything was sent (no connection, an unconfirmed save); doubles up to the longest. */
export const RETRY_MS = 30_000;
const RETRY_MAX_MS = 480_000;

/** What became of a suggestion whose acceptance was sent from this editor. */
type Sent = "sending" | "applied" | "unapplied";
// Kept with the editor, not the card: a card that is closed and opened again must not send a second acceptance.
const sentFrom = new WeakMap<Editor, Map<string, Sent>>();

// Kept with the editor for the same reason: a rejection the server did not take leaves the suggestion waiting in the list.
const rejectedIn = new WeakMap<Editor, Set<string>>();

/** The student rejects this suggestion in this editor: from now on it is not applied by itself. */
export function holdRejected(editor: Editor, suggestionId: string): void {
  const held = rejectedIn.get(editor);
  if (held) held.add(suggestionId); else rejectedIn.set(editor, new Set([suggestionId]));
}

type AcceptEvent = { transaction: { getMeta(key: string): unknown } };
const enteredId = ({ transaction }: AcceptEvent) => (transaction.getMeta(SUGGESTION_ACCEPT_META) as AcceptMeta | undefined)?.suggestionId;

function sentIn(editor: Editor): Map<string, Sent> {
  const known = sentFrom.get(editor);
  if (known) return known;
  const sent = new Map<string, Sent>();
  sentFrom.set(editor, sent);
  // Listens as long as the editor lives, so an acceptance by hand counts whichever card it came from.
  editor.on("transaction", (event) => {
    const id = enteredId(event);
    if (id !== undefined) sent.set(id, "applied");
  });
  return sent;
}

const WRITING_EVENTS = ["keydown", "beforeinput", "compositionstart", "compositionupdate", "compositionend", "paste", "cut", "drop", "pointerdown"] as const;

/** When the student last wrote or worked with the pointer. Only a time is kept: no key, no text. */
function watchWriting(editor: Editor) {
  let at = Date.now();
  const touch = () => { at = Date.now(); };
  const drag = (event: PointerEvent) => { if (event.buttons !== 0) touch(); };
  for (const name of WRITING_EVENTS) document.addEventListener(name, touch, true);
  document.addEventListener("pointermove", drag, true);
  editor.on("update", touch);
  return {
    last: () => at,
    /** Milliseconds until the pause is long enough; 0 when it is. */
    left: () => (editor.view.composing ? WRITING_PAUSE_MS : Math.max(0, at + WRITING_PAUSE_MS - Date.now())),
    stop() {
      for (const name of WRITING_EVENTS) document.removeEventListener(name, touch, true);
      document.removeEventListener("pointermove", drag, true);
      editor.off("update", touch);
    },
  };
}

export type AutoApplyDeps = {
  editor: Editor;
  /** The same session, and the work still open for writing in this editor. */
  open: () => boolean;
  /** The student is deciding a suggestion by hand right now. */
  deciding: () => boolean;
  readMode: () => Promise<DirectEditRead>;
  /** `decideSuggestion(…, "accept", …)`; `allow` is asked right before the acceptance, `sending` is told that it is being sent. */
  accept: (suggestion: Suggestion, allow: () => Promise<boolean>, sending: () => void) => Promise<ActionOutcome>;
  /** Reads the list again; the answer comes back through `listed`. */
  refresh: () => void;
  /** An edit entered the text; `pending` while its save is not confirmed. */
  onApplied: (outcome: "ok" | "pending") => void;
};

export type AutoApply = {
  /** A newly read list, oldest first. Returns the edits the server holds as accepted that never entered this text. */
  listed: (rows: readonly Suggestion[]) => readonly Suggestion[];
  stop: () => void;
};

export function autoApply(deps: AutoApplyDeps): AutoApply {
  const { editor } = deps;
  const sent = sentIn(editor);
  const writing = watchWriting(editor);
  let rows: readonly Suggestion[] = [];
  let missing: readonly Suggestion[] = [];
  let running = false;
  let stopped = false;
  const waits = new Map<string, { readonly until: number; readonly failures: number }>();

  const ready = () => !stopped && !editor.isDestroyed && editor.isEditable && deps.open() && !deps.deciding() && navigator.onLine !== false;
  const rejected = (s: Suggestion) => rejectedIn.get(editor)?.has(s.id) === true;
  const next = () => rows.find((s) => s.state === "pending" && !s.isOwn && !sent.has(s.id) && !rejected(s) &&
    Date.now() >= (waits.get(s.id)?.until ?? 0) && planAcceptance(editor.state.doc, s) !== null);
  const direct = async () => {
    try {
      const read = await deps.readMode();
      return read.kind === "ready" && read.state.enabled;
    } catch { return false; }
  };
  async function pause(): Promise<boolean> {
    for (let left = writing.left(); !stopped && left > 0; left = writing.left()) {
      await new Promise<void>((resolve) => setTimeout(resolve, left));
    }
    return !stopped;
  }

  // An edit named as missing entered the text after all, accepted by hand on its comment: the list is read again.
  const byHand = (event: AcceptEvent) => {
    const id = enteredId(event);
    if (missing.some((s) => s.id === id)) deps.refresh();
  };
  editor.on("transaction", byHand);

  async function one(s: Suggestion): Promise<void> {
    const focused = editor.view.hasFocus();
    const startedAt = writing.last();
    let refused: "mode" | "busy" | null = null;
    // The editor is held by now, so it is not editable; the hold itself is checked by the decision.
    const free = () => !stopped && !rejected(s) && deps.open() && !deps.deciding() && writing.last() === startedAt && !editor.view.composing;
    const allow = async () => {
      if (!free()) { refused = "busy"; return false; }
      if (!(await direct())) { refused = "mode"; return false; }
      if (!free()) { refused = "busy"; return false; }
      return true;
    };
    let out: ActionOutcome;
    try { out = await deps.accept(s, allow, () => { sent.set(s.id, "sending"); }); } catch { out = "unavailable"; }
    if (sent.has(s.id)) {
      waits.delete(s.id);
      if (sent.get(s.id) === "applied") deps.onApplied(out === "ok" ? "ok" : "pending");
      else sent.set(s.id, "unapplied");
    } else if (refused === null) {
      const failures = waits.get(s.id)?.failures ?? 0;
      waits.set(s.id, { until: Date.now() + Math.min(RETRY_MAX_MS, RETRY_MS * 2 ** failures), failures: failures + 1 });
    }
    // Holding the editor takes the focus from it. It is given back only if nothing else took it meanwhile; the page does not scroll.
    const active = document.activeElement;
    if (focused && !editor.isDestroyed && editor.isEditable && (active === null || active === document.body)) editor.view.focus();
  }

  async function run(): Promise<void> {
    if (running || stopped || !ready() || !next()) return;
    running = true;
    let tried = false;
    try {
      if (!(await pause()) || !ready() || !next()) return;
      if (!(await direct())) return;
      // The student may have written, or the list may have changed, while the setting was read.
      const s = ready() && writing.left() === 0 ? next() : undefined;
      if (s) await one(s);
      tried = true;
    } finally {
      running = false;
      if (tried && !stopped) deps.refresh();
    }
  }

  return {
    listed(list) {
      rows = list;
      void run();
      // While the student decides by hand, the server may hold an acceptance whose text is only just coming: nothing new is named.
      if (!deps.deciding()) missing = list.filter((s) => s.state === "accepted");
      return missing.filter((s) => sent.get(s.id) === "unapplied");
    },
    stop() { stopped = true; writing.stop(); editor.off("transaction", byHand); },
  };
}
