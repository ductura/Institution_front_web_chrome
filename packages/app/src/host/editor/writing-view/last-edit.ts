import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { Selection, TextSelection, type EditorState } from "@tiptap/pm/state";
import { cssZoomOf } from "@ductura/ui";
import { useEffect, useRef } from "react";

import { deviceOwner } from "@/client/device-forget";

import { forgetMark, otherDevicePlace, SERVER_MS, sendPlace, type Place } from "./edit-place-sync";

const valid = (id: unknown): id is string => typeof id === "string" && /^[a-zA-Z0-9_-]{1,64}$/u.test(id);

export function editPlace(state: EditorState): Place | null {
  const { $head, empty } = state.selection;
  const block: unknown = $head.parent.attrs.nodeId;
  return empty && $head.depth === 1 && $head.parent.isTextblock && valid(block)
    ? { block, offset: $head.parentOffset } : null;
}

export function locateEdit(doc: PmNode, raw: unknown): number | null {
  if (!raw || typeof raw !== "object" || !("block" in raw) || !("offset" in raw)) return null;
  const { block, offset } = raw;
  if (!valid(block) || typeof offset !== "number" || !Number.isSafeInteger(offset) || offset < 0) return null;
  let found: number | null = null;
  doc.forEach((node, at) => {
    if (node.attrs.nodeId !== block || !node.isTextblock) return;
    if (found !== null || offset > node.content.size) { found = -1; return; }
    const pos = at + 1 + offset;
    const here = doc.resolve(pos);
    // Offsets are UTF-16. Never resume inside a character after another device edits the block.
    found = here.textOffset && /^[\uDC00-\uDFFF]/u.test(here.nodeAfter?.text ?? "") ? -1 : pos;
  });
  return found === -1 ? null : found;
}

const parsePlace = (raw: string | null) => JSON.parse(raw ?? "null") as Place | null;

const watched = new Map<string, string | null>();
/**
 * Empties this tab's copy under `key` once the device is no longer `owner`'s. It outlives the editor on purpose: the
 * page hears of a sign-out in another tab, and closes the sheet, before it sees what that tab did to the storage.
 */
function forgetWithOwner(key: string, owner: string | null): void {
  const drop = () => { try { window.sessionStorage.removeItem(key); } catch { /* nothing kept there */ } };
  if (watched.has(key)) {
    // The work was opened in this tab before, by someone else.
    if (watched.get(key) !== owner) drop();
    watched.set(key, owner);
    return;
  }
  watched.set(key, owner);
  const check = () => {
    if (deviceOwner() === watched.get(key)) return;
    drop();
    forgetMark(key);
    watched.delete(key);
    window.removeEventListener("storage", check);
    window.removeEventListener("pageshow", check);
  };
  window.addEventListener("storage", check);
  window.addEventListener("pageshow", check);
}

/** How long after the last letter the place inside one block goes to the device. */
const DEVICE_MS = 1000;

/** The cursor where nobody has put it yet: at the start of a new work, at the end of one read from the device. */
const untouched = ({ selection, doc }: EditorState) =>
  selection.empty && (selection.from === 1 || selection.eq(Selection.atEnd(doc)));

/** Pages of a long work are laid out some time after it opens; past this the sheet stays where it is. */
const SETTLE_MS = 5000;
const TOUCHED = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

/**
 * Brings the place into view and keeps it there while the pages above it are still being laid out. Moves only the sheet,
 * and stops for good at the reader's first touch, wheel or key. Returns the stop.
 */
function followPlace(editor: Editor, stage: HTMLElement, placeOf: () => number | null): () => void {
  let frame = 0;
  const show = () => {
    const pos = placeOf();
    if (!stage.isConnected || editor.isDestroyed || editor.isFocused || pos === null || editor.state.selection.head !== pos) return stop();
    const box = stage.getBoundingClientRect();
    const caret = editor.view.coordsAtPos(pos);
    if (caret.bottom > box.bottom || caret.top < box.top) {
      stage.scrollTop += (caret.top - box.top - box.height / 3) / (cssZoomOf(stage) || 1);
    }
  };
  const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(show); };
  const laidOut = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(later);
  const timer = setTimeout(() => stop(), SETTLE_MS);
  function stop() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    laidOut?.disconnect();
    for (const name of TOUCHED) window.removeEventListener(name, stop, true);
  }
  for (const name of TOUCHED) window.addEventListener(name, stop, { capture: true, passive: true });
  laidOut?.observe(editor.view.dom);
  later();
  return stop;
}

/**
 * ED-POB-10: the place of the last edit in one work. Store only an opaque block id and an offset, never draft text.
 * The tab keeps it at every letter; the device gets it when the writing moves to another block, a second after the
 * last letter and when the page is hidden or left before that, so a closed browser opens the work at the same place.
 * The place belongs to the person the device was marked with when the work opened: once that mark is gone or another's,
 * also through another tab, nothing more is written and this tab's copy goes. Only the person's own writing is ever a
 * reason to write, never the end of the page.
 * ED-POB-10.b: the server gets it too, once the writing rests and when the page is left; a place another device left
 * there wins over this device's, unless the person has already written or moved here.
 */
export function useLastEdit(editor: Editor | null, documentId: string | undefined, writable: boolean) {
  const last = useRef<Place | null>(null);
  const started = useRef<Editor | null>(null);
  const opened = useRef<{ editor: Editor; owner: string | null; lost: boolean } | null>(null);
  const canResume = useRef<(() => boolean) | null>(null);
  useEffect(() => {
    if (!editor || editor.isDestroyed || !writable || !documentId) return;
    const key = "ductura.editor.edit-place." + documentId;
    // Read once per opened work: this effect may run again after the person has signed out elsewhere.
    if (opened.current?.editor !== editor) opened.current = { editor, owner: deviceOwner(), lost: false };
    const opening = opened.current;
    const { owner } = opening;
    /** False once the device is no longer this person's; the tab then forgets the place too. */
    const stillOwn = () => {
      if (opening.lost) return false;
      if (deviceOwner() === owner) return true;
      opening.lost = true;
      last.current = null;
      try { window.sessionStorage.removeItem(key); } catch { /* nothing kept there */ }
      return false;
    };
    // A missing or unreadable owner cannot establish whose saved place this is.
    const mayRestore = () => owner !== null && /^[0-9a-f]{64}$/.test(owner) && stillOwn();
    canResume.current = mayRestore;
    forgetWithOwner(key, owner);
    let waiting: ReturnType<typeof setTimeout> | undefined;
    let devicePlace: string | null = null;
    let resting: ReturnType<typeof setTimeout> | undefined;
    let wrote = false;
    const toServer = () => {
      clearTimeout(resting);
      resting = undefined;
      if (!last.current || !mayRestore()) return;
      // As for the device: a sign-out elsewhere has removed the copy, and nothing is written over that.
      try { if (window.localStorage.getItem(key) !== JSON.stringify(last.current)) return; } catch { return; }
      void sendPlace(documentId, key, last.current, mayRestore);
    };
    const toDevice = (closing = false) => {
      clearTimeout(waiting);
      waiting = undefined;
      if (!mayRestore()) return;
      try {
        const kept = window.sessionStorage.getItem(key);
        if (!kept || kept !== JSON.stringify(last.current)) return;
        // A sign-out can remove this key before its owner mark disappears. When leaving
        // only advance our own existing copy, never recreate it or overwrite another tab.
        if (closing && (!devicePlace || window.localStorage.getItem(key) !== devicePlace)) return;
        window.localStorage.setItem(key, kept);
        devicePlace = kept;
      } catch { /* this tab only */ }
    };
    const onLeave = () => {
      if (waiting !== undefined) toDevice(true);
      if (resting !== undefined) toServer();
    };
    const onHide = () => { if (document.visibilityState === "hidden") onLeave(); };
    const remember = () => {
      if (!editor.isEditable || !mayRestore()) return;
      // Table cells own the DOM focus. The editor selection can still point at an earlier paragraph.
      const root = editor.view.dom;
      const active = root.ownerDocument.activeElement;
      const inCell = !!active && root.contains(active) && !!active.closest("td[data-row], th[data-row]");
      if (!inCell && !editor.isFocused) return;
      const next = inCell ? null : editPlace(editor.state);
      const moved = next?.block !== last.current?.block;
      last.current = next;
      wrote = true;
      clearTimeout(resting);
      resting = next ? setTimeout(toServer, SERVER_MS) : undefined;
      try {
        if (next) window.sessionStorage.setItem(key, JSON.stringify(next));
        else {
          window.sessionStorage.removeItem(key);
          window.localStorage.removeItem(key);
        }
      } catch { /* memory only */ }
      clearTimeout(waiting);
      waiting = undefined;
      // The final keyboard update can follow visibilitychange, when timers may already be suspended.
      if (moved || (next && document.visibilityState === "hidden")) toDevice();
      else if (next) waiting = setTimeout(toDevice, DEVICE_MS);
    };
    try {
      if (mayRestore()) {
        devicePlace = window.localStorage.getItem(key);
        last.current = parsePlace(window.sessionStorage.getItem(key)) ?? parsePlace(devicePlace);
      }
    } catch { last.current = null; }
    const initial = editor.state;
    const auto = started.current !== editor && !location.hash && !location.search;
    let unfollow = () => {};
    let gone = false;
    let acted = false;
    /** The selection this hook put there itself; anything else means the person has moved. */
    let placed: EditorState["selection"] | null = null;
    const onAct = () => { acted = true; };
    for (const name of TOUCHED) window.addEventListener(name, onAct, { capture: true, passive: true });
    const restore = () => {
      if (!auto || acted || !mayRestore() || editor.isDestroyed || !editor.isEditable || editor.isFocused || editor.view.composing) return;
      const state = editor.state;
      const where = placed ? state.selection.eq(placed) : state.selection.eq(initial.selection) && untouched(state);
      if (state.doc !== initial.doc || !where || document.querySelector("dialog[open]")) return;
      const stage = editor.view.dom.closest<HTMLElement>("[data-work-scroll]");
      if (!stage || (!placed && stage.scrollTop > 0)) return;
      const pos = locateEdit(state.doc, last.current);
      if (pos === null) return;
      // Do not call focus on open (especially on phones).
      editor.view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos))
        .setMeta("addToHistory", false));
      placed = editor.state.selection;
      // A blurred ProseMirror does not scroll to its selection.
      unfollow();
      unfollow = followPlace(editor, stage, () => mayRestore() ? locateEdit(editor.state.doc, last.current) : null);
    };
    const frame = requestAnimationFrame(() => {
      started.current = editor;
      restore();
    });
    if (mayRestore()) {
      // Only into a sheet still open and untouched by writing, and only a block this copy of the work has.
      const usable = (place: Place) => !gone && !wrote && mayRestore() && locateEdit(editor.state.doc, place) !== null;
      void otherDevicePlace(documentId, key, usable).then((place) => {
        if (!place) return;
        last.current = place;
        try {
          window.sessionStorage.setItem(key, JSON.stringify(place));
          window.localStorage.setItem(key, JSON.stringify(place));
          devicePlace = JSON.stringify(place);
        } catch { /* memory only */ }
        restore();
      });
    }
    const checkOwner = () => { if (!stillOwn()) unfollow(); };
    window.addEventListener("storage", checkOwner);
    window.addEventListener("pageshow", checkOwner);
    editor.on("update", remember);
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", onLeave);
    return () => {
      gone = true;
      for (const name of TOUCHED) window.removeEventListener(name, onAct, true);
      canResume.current = null;
      window.removeEventListener("storage", checkOwner);
      window.removeEventListener("pageshow", checkOwner);
      cancelAnimationFrame(frame);
      unfollow();
      editor.off("update", remember);
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", onLeave);
      onLeave();
      last.current = null;
    };
  }, [editor, documentId, writable]);

  return () => {
    if (!editor || editor.isDestroyed || !editor.isEditable || !documentId || !canResume.current?.()) return false;
    const pos = locateEdit(editor.state.doc, last.current);
    if (pos === null) return false;
    return editor.chain().focus().setTextSelection(pos).scrollIntoView().run();
  };
}
