// ED-OGL-20-RUCNA-KOPIJA: Ctrl+S (Cmd+S on a Mac) keeps a copy of the work under the name "Ručna kopija", as
// the sample does (ogledni-rad/app.js, action 'save': saveSnapshot('Ručna kopija'), toast 'Kopija je spremljena.'; here the toast also says where).
// Here the copy is a named point of the work's history on the server (work.checkpoints.post), the same one
// "Spremi kopiju" of "Povijest rada" makes, so it is listed under the work's versions. The point names the newest
// text the server holds, so the key first waits until the changes in this tab are confirmed; a copy of an older
// text is never announced as saved. While a dialog is open the key is left alone, as in the sample.
import type { CheckpointResult } from "../../../../../../src/client/time-machine.ts";
import { workHistoryHr as t } from "./messages.hr";
import { editorShortcutsOn } from "@/components/editor/commands/shortcut-settings";
import { offerToolbarAction, TOOLBAR_PALETTE_EVENT } from "../toolbar/palette-request";

/** How long the key waits for the changes in this tab to reach the server before it says the copy was not made. */
export const MANUAL_COPY_WAIT_MS = 8_000;
const POLL_MS = 200;

export type ManualCopyOutcome = "saved" | "alreadySaved" | "locked" | "unconfirmed" | "noSavedRevision" | "signedOut" | "failed";
export type ManualCopyTone = "neutral" | "error";

export type ManualCopyDeps = {
  readonly documentId: string;
  /** Whether a copy may be made now: false once the work in this tab is submitted. */
  readonly may: () => boolean;
  /** Whether this tab holds changes the server has not confirmed yet. */
  readonly unconfirmed: () => boolean;
  readonly save: (documentId: string, name: string) => Promise<CheckpointResult>;
  readonly say: (text: string, tone: ManualCopyTone) => void;
  readonly waitMs?: number;
  readonly pollMs?: number;
};

/** Ctrl+S or Cmd+S (Shift as the sample allows); never with Alt, which is AltGr on a Croatian keyboard. */
export function isManualCopyKey(event: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey" | "isComposing" | "key">): boolean {
  return (event.ctrlKey || event.metaKey) && !event.altKey && !event.isComposing && typeof event.key === "string" && event.key.toLowerCase() === "s";
}

/** Makes the copy: waits for the tab's changes to be confirmed, then names the newest saved text "Ručna kopija". */
export async function saveManualCopy(deps: ManualCopyDeps): Promise<ManualCopyOutcome> {
  if (!deps.may()) return "locked";
  const until = Date.now() + (deps.waitMs ?? MANUAL_COPY_WAIT_MS);
  while (deps.unconfirmed()) {
    if (Date.now() >= until) return "unconfirmed";
    await new Promise<void>((resolve) => setTimeout(resolve, deps.pollMs ?? POLL_MS));
  }
  if (!deps.may()) return "locked";
  try {
    const done = await deps.save(deps.documentId, t.manualCopyName);
    return done.kind === "unavailable" ? "failed" : done.kind;
  } catch {
    return "failed";
  }
}

/** What the toast says after the key; only a copy the server kept is said to be saved. */
export function manualCopyNote(outcome: ManualCopyOutcome): { readonly text: string; readonly tone: ManualCopyTone } {
  switch (outcome) {
    case "saved": return { text: t.manualCopySaved, tone: "neutral" };
    case "alreadySaved": return { text: t.manualCopyAlready, tone: "neutral" };
    case "locked": return { text: t.manualCopyLocked, tone: "neutral" };
    case "unconfirmed": return { text: t.manualCopyUnconfirmed, tone: "error" };
    case "noSavedRevision": return { text: t.nothingSaved, tone: "error" };
    case "signedOut": return { text: t.signedOut, tone: "error" };
    case "failed": return { text: t.manualCopyFailed, tone: "error" };
  }
}

/**
 * Listens for the key on the page; returns the way to stop. The browser's own "Save page" never opens over the
 * work (the key is taken even while a copy is being made); a second press during that is not a second copy.
 */
export function listenManualCopyKey(deps: ManualCopyDeps, target: Document = document): () => void {
  let busy = false;
  let live = true;
  const copy = () => {
    if (busy) return;
    busy = true;
    void saveManualCopy(deps).then((outcome) => {
      if (!live) return;
      const { text, tone } = manualCopyNote(outcome);
      deps.say(text, tone);
    }).finally(() => { busy = false; });
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.defaultPrevented || !isManualCopyKey(event)) return;
    if (target.querySelector('dialog[open][aria-modal="true"]') !== null) return;
    event.preventDefault();
    // Shortcuts switched off: still no "Save page" over the work, and no copy.
    if (!event.repeat && editorShortcutsOn()) copy();
  };
  // ED-POB-76: the palette asks for the same copy.
  const onAsked = (event: Event) => {
    if ((event as CustomEvent).detail !== "manualCopy") return;
    event.preventDefault();
    copy();
  };
  target.addEventListener(TOOLBAR_PALETTE_EVENT, onAsked);
  target.addEventListener("keydown", onKey);
  const withdraw = offerToolbarAction("manualCopy");
  return () => {
    live = false;
    target.removeEventListener("keydown", onKey);
    target.removeEventListener(TOOLBAR_PALETTE_EVENT, onAsked);
    withdraw();
  };
}
