"use client";

// ED-CIJELI (prototype spell.js + text2.js): the Croatian spelling check in the work editor. The engine, the
// dictionary (public/dictionaries/hr, hunspell-asm) and the click popover exist in src/components/editor/spelling;
// this host registers the underline on the open editor and answers the Prikaz / palette requests. Nothing leaves the
// device: the dictionary is a local file, the switch and the student's words are in this browser's storage.
import { useEffect, useMemo, useReducer } from "react";

import { useLocalEditor } from "@/components/editor/LocalDocument";
import { goToNext, toggleSpelling } from "@/components/editor/spelling/commands";
import { SpellingController } from "@/components/editor/spelling/controller";
import { spellingKey, spellingPlugin } from "@/components/editor/spelling/plugin";
import { SpellingPopover } from "@/components/editor/spelling/SpellingPopover";
import { editorSpellingHr as t } from "@/components/editor/spelling/messages.hr";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { SPELLING_NEXT_REQUEST, SPELLING_STATE_CHANGED, SPELLING_TOGGLE_REQUEST } from "./spelling-request";

export function SpellingHost({ workId }: { workId: string }) {
  const editor = useLocalEditor();
  const toast = useStudentToast();
  const controller = useMemo(() => new SpellingController({ workId }), [workId]);
  const [, rerender] = useReducer((n: number) => n + 1, 0);

  useEffect(() => controller.subscribe(() => {
    rerender();
    document.dispatchEvent(new CustomEvent(SPELLING_STATE_CHANGED, { detail: { status: controller.status } }));
  }), [controller]);

  // The underline: only on a live editor; a failed dictionary load is said once, the sheet stays as it was.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(spellingPlugin(controller, () => editor.isEditable));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(spellingKey); };
  }, [editor, controller]);

  const failed = controller.status === "fail";
  useEffect(() => { if (failed) toast(t.toastFailed); }, [failed, toast]);

  useEffect(() => {
    if (!editor) return;
    const toggle = (e: Event) => { e.preventDefault(); toast(toggleSpelling(controller)); };
    const next = (e: Event) => { e.preventDefault(); if (!editor.isDestroyed) toast(goToNext(editor, controller)); };
    document.addEventListener(SPELLING_TOGGLE_REQUEST, toggle);
    document.addEventListener(SPELLING_NEXT_REQUEST, next);
    return () => {
      document.removeEventListener(SPELLING_TOGGLE_REQUEST, toggle);
      document.removeEventListener(SPELLING_NEXT_REQUEST, next);
    };
  }, [editor, controller, toast]);

  if (!editor) return null;
  return <SpellingPopover editor={editor} controller={controller} onMessage={toast} />;
}
