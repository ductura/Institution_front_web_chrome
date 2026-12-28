"use client";

import type { Editor } from "@tiptap/core";
import { useEffect, useMemo, useState } from "react";

import { TEXT_READ_DELAY_MS } from "../use-editor-read";
import { readReviewDoc } from "./model";

/** The panel is keyed by editor and work. Read immediately on mount, then once per burst of edits. */
export function useReviewDoc(editor: Editor) {
  const [doc, setDoc] = useState(() => editor.state.doc);
  const [typing, setTyping] = useState(false);
  useEffect(() => {
    let last = doc;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      if (editor.isDestroyed || last === editor.state.doc) return;
      last = editor.state.doc;
      setTyping(true);
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (editor.isDestroyed) return;
        setDoc(editor.state.doc);
        setTyping(false);
      }, TEXT_READ_DELAY_MS);
    };
    editor.on("transaction", update);
    update();
    return () => { editor.off("transaction", update); clearTimeout(timer); };
  }, [editor, doc]);
  const model = useMemo(() => readReviewDoc(doc), [doc]);
  return { doc, model, typing };
}
