"use client";

// WEB-TRAG-DEV: mounts the input trace on the editor of the open work, in a development build only. The trace itself
// (model.ts) is loaded by a dynamic import that sits inside the production check, so a production build does not
// contain it (input-trace.production.test.ts). Off unless the build is made with NEXT_PUBLIC_DUCTUS_INPUT_TRACE=1.
import { useEffect } from "react";
import { useLocalEditor } from "@/components/editor/LocalDocument";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

export function InputTraceHost() {
  const editor = useLocalEditor();
  return editor ? <InputTraceOn editor={editor} /> : null;
}

function InputTraceOn({ editor }: { editor: Editor }) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DUCTUS_INPUT_TRACE === "1") {
      let off = () => {};
      let live = true;
      void Promise.all([import("./model"), import("./messages.hr")]).then(([{ createInputTrace }, { inputTraceHr }]) => {
        if (!live || editor.isDestroyed) return;
        const trace = createInputTrace(editor.view.dom, { startedMessage: inputTraceHr.started });
        const view = editor.view.dom.ownerDocument.defaultView;
        if (view) Object.defineProperty(view, "trag", { value: trace, configurable: true });
        off = () => { trace.dispose(); if (view) Object.defineProperty(view, "trag", { value: undefined, configurable: true }); };
      });
      return () => { live = false; off(); };
    }
  }, [editor]);
  return null;
}
