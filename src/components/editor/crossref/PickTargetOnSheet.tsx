"use client";

import type { Editor } from "@tiptap/core";
import { useCallback, useEffect, useRef, useState } from "react";
import { ToastRegion } from "@ductura/ui";

import { crossReferenceTargets } from "../../../../packages/editor-core/src/editor/cross-references";
import { useEscLayer } from "../esc-layers";
import { crossReferenceMessages as t } from "./messages.hr";
import styles from "./PickTargetOnSheet.module.css";

type Props = {
  editor: Editor;
  /** Writes the reference; false when the place it was started from is gone. */
  onPick: (targetId: string) => boolean;
  /** Gives up and returns to the text. */
  onClose: () => void;
  /** Gives up because the student went on with something else. */
  onAbandon: () => void;
};

/** A phone has no Esc key, and its student taps. */
const touch = () => window.matchMedia?.("(max-width: 760px), (pointer: coarse)").matches ?? false;
const CONTROL = "button, a, input, select, textarea, [role=\"button\"]";

/** The innermost place a reference can point to under the pointer. */
function targetUnder(editor: Editor, node: Node): string | null {
  return crossReferenceTargets(editor.state.doc).findLast(({ pos }) => {
    const dom = editor.view.nodeDOM(pos);
    return dom instanceof Element && dom.contains(node);
  })?.id ?? null;
}

/** ED-POB-126: a started cross-reference takes its target from a click on the sheet. The list in the window is the keyboard's way. */
export function PickTargetOnSheet({ editor, onPick, onClose, onAbandon }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  // The live region is on the page before its text, so a screen reader announces it.
  // Every message is a new toast, so that a second miss is announced as well.
  const [message, setMessage] = useState({ id: 0, text: "" });
  const say = useCallback((text: string) => setMessage(({ id }) => ({ id: id + 1, text })), []);
  useEscLayer(true, onClose);
  useEffect(() => { say(touch() ? t.pickStatusTouch : t.pickStatus); }, [say]);
  useEffect(() => { if (message.id > 0) bar.current?.querySelector("button")?.focus(); }, [message.id]);

  useEffect(() => {
    const sheet = editor.view.dom;
    const page = sheet.ownerDocument;
    const { cursor } = sheet.style;
    sheet.style.cursor = "crosshair";
    // The click only names the target: neither the caret nor a mark's own window may react to it.
    const pointer = (event: Event) => {
      if (!(event.target instanceof Node)) return;
      if (!sheet.contains(event.target)) {
        // A control pressed from the keyboard sends only a click, with no count.
        if ((event.type === "pointerdown" || (event.type === "click" && (event as MouseEvent).detail === 0)) && event.target instanceof Element && event.target.closest(CONTROL)
          && !bar.current?.contains(event.target)) onAbandon();
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.type !== "click") return;
      const id = targetUnder(editor, event.target);
      if (id === null) say(touch() ? t.pickMissTouch : t.pickMiss);
      else if (!onPick(id)) say(t.insertUnavailable);
    };
    const events = ["pointerdown", "mousedown", "click"] as const;
    for (const name of events) page.addEventListener(name, pointer, true);
    editor.on("update", onAbandon);
    return () => {
      for (const name of events) page.removeEventListener(name, pointer, true);
      editor.off("update", onAbandon);
      sheet.style.cursor = cursor;
    };
  }, [editor, onPick, onAbandon, say]);

  return (
    <div ref={bar} className={styles.bar}>
      <ToastRegion toasts={message.id > 0 ? [{ ...message, tone: "neutral" }] : []} onDismiss={onClose}
        label={t.pickLabel} closeLabel={t.pickCancel} />
    </div>
  );
}
