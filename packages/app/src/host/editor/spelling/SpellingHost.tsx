"use client";

// ED-PRAVOPIS (prototype rich.js §3): the spelling check in the live editor. Rendered inside the
// LocalDocumentProvider (sessionControls of the work page): it registers the wavy underline on the
// editor, shares its controller with the toolbar's "Prikaz ▾ → Pisanje" and opens the popover on a
// marked word. Only drawing and the student's own word lists in this browser; nothing goes to the server.
import { useEffect, useMemo } from "react";

import { useLocalEditor } from "@/components/editor/LocalDocument";
import { SpellingController, SpellingPopover, spellingKey, spellingPlugin } from "@/components/editor/spelling";

import { useStudentToast } from "../../student/toast/StudentToasts";
import { setActiveSpelling } from "./active-spelling";

export function SpellingHost({ workId }: { workId: string }) {
  const editor = useLocalEditor();
  const toast = useStudentToast();
  const controller = useMemo(() => new SpellingController({ workId }), [workId]);

  useEffect(() => {
    setActiveSpelling(controller);
    return () => setActiveSpelling(null, controller);
  }, [controller]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.registerPlugin(spellingPlugin(controller, () => !editor.isDestroyed && editor.isEditable));
    return () => { if (!editor.isDestroyed) editor.unregisterPlugin(spellingKey); };
  }, [editor, controller]);

  return <SpellingPopover editor={editor} controller={controller} onMessage={(text) => toast(text)} />;
}
