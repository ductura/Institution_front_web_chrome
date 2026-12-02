"use client";

// ED-PRAVOPIS (prototype rich.js §3): the spelling check in the live editor. Rendered inside the
// LocalDocumentProvider (sessionControls of the work page): it registers the wavy underline on the
// editor, shares its controller with the toolbar's "Prikaz ▾ → Pisanje" and opens the popover on a
// marked word. Only drawing and the student's own word lists in this browser; nothing goes to the server.
import { useEffect, useMemo } from "react";

import { useLocalEditor } from "@/components/editor/LocalDocument";
import { SpellingController, SpellingPopover, spellingKey, spellingPlugin } from "@/components/editor/spelling";
import { DICTIONARY_BASE, loadHrSpeller } from "@/components/editor/spelling/engine";
import { editorSpellingHr } from "@/components/editor/spelling/messages.hr";

import { BASE_PATH } from "../../../bases";
import { useStudentToast } from "../../student/toast/StudentToasts";
import { setActiveSpelling } from "./active-spelling";

/** The dictionary as this host serves it: packages/app/public/dictionaries/hr under the basePath. */
export const HOST_DICTIONARY_BASE = `${BASE_PATH}${DICTIONARY_BASE}`;

export function SpellingHost({ workId }: { workId: string }) {
  const editor = useLocalEditor();
  const toast = useStudentToast();
  const controller = useMemo(
    () => new SpellingController({ workId, load: () => loadHrSpeller(undefined, HOST_DICTIONARY_BASE) }),
    [workId],
  );

  useEffect(() => {
    setActiveSpelling(controller);
    return () => setActiveSpelling(null, controller);
  }, [controller]);

  // ED-CIJELI: a dictionary that cannot load is said once per load, so the student knows why nothing is underlined.
  useEffect(() => {
    let said = false;
    return controller.subscribe(() => {
      if (controller.status === "fail" && !said) { said = true; toast(editorSpellingHr.toastFailed); }
      if (controller.status !== "fail") said = false;
    });
  }, [controller, toast]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(spellingPlugin(controller, () => !editor.isDestroyed && editor.isEditable));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(spellingKey); };
  }, [editor, controller]);

  return <SpellingPopover editor={editor} controller={controller} onMessage={(text) => toast(text)} />;
}
