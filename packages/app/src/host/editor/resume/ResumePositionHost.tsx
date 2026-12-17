"use client";

// ED-STUD-OTVORI-ZADNJE: the work opens where the student last wrote (caret and scroll). The position is kept only on
// this device, per work, and never reaches the server, the evidence or the input trace: this host only moves the
// selection (no change of text) and the scroll of the sheet. It draws nothing.
import { useEffect } from "react";
import { TextSelection } from "@tiptap/pm/state";

import { useLocalEditor, useLocalReadyIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { clampHead, clampScroll, readResume, RESUME_THROTTLE_MS, throttleTrailing, writeResume, type ResumeStorage } from "./resume-model";

const browserStorage = (): ResumeStorage | null => { try { return typeof window === "undefined" ? null : window.localStorage; } catch { return null; } };

/** The nearest ancestor that scrolls the sheet, or null when the page itself scrolls. */
export function scrollerOf(dom: HTMLElement): HTMLElement | null {
  for (let el = dom.parentElement; el && el !== document.body; el = el.parentElement) {
    const y = getComputedStyle(el).overflowY;
    if (y === "auto" || y === "scroll") return el;
  }
  return null;
}

const maxScrollOf = (scroller: HTMLElement | null): number => scroller
  ? scroller.scrollHeight - scroller.clientHeight
  : document.documentElement.scrollHeight - window.innerHeight;
const scrollOf = (scroller: HTMLElement | null): number => scroller ? scroller.scrollTop : window.scrollY;
const scrollTo = (scroller: HTMLElement | null, top: number): void => { if (scroller) scroller.scrollTop = top; else window.scrollTo(0, top); };

export function ResumePositionHost({ workId, storage }: { workId: string; storage?: ResumeStorage | null }) {
  const editor = useLocalEditor();
  const ready = useLocalReadyIfAny();

  useEffect(() => {
    if (!ready || !editor || editor.isDestroyed || !workId) return;
    const store = storage === undefined ? browserStorage() : storage;
    const view = editor.view;
    const scroller = scrollerOf(view.dom as HTMLElement);
    let saving = false;
    let frame = 0;

    const save = throttleTrailing(() => {
      if (!saving || editor.isDestroyed) return;
      writeResume(store, workId, { head: editor.state.selection.head, scroll: Math.round(scrollOf(scroller)) });
    }, RESUME_THROTTLE_MS);

    const saved = readResume(store, workId);
    if (saved) {
      try {
        const doc = editor.state.doc;
        const head = clampHead(saved.head, doc.content.size);
        view.dispatch(editor.state.tr.setSelection(TextSelection.near(doc.resolve(head))).setMeta("addToHistory", false));
      } catch { /* a stale position falls back to the start */ }
      frame = requestAnimationFrame(() => {
        scrollTo(scroller, clampScroll(saved.scroll, maxScrollOf(scroller)));
        saving = true;
      });
    } else {
      saving = true;
    }

    editor.on("selectionUpdate", save.call);
    const target: EventTarget = scroller ?? window;
    target.addEventListener("scroll", save.call, { passive: true });
    const onHide = () => save.flush();
    window.addEventListener("pagehide", onHide);
    return () => {
      cancelAnimationFrame(frame);
      save.flush();
      editor.off("selectionUpdate", save.call);
      target.removeEventListener("scroll", save.call);
      window.removeEventListener("pagehide", onHide);
    };
  }, [ready, editor, workId, storage]);

  return null;
}
