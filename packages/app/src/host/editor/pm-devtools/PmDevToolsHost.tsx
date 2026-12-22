"use client";

// ED-PM-DEVTOOLS: mounts the ProseMirror inspector (prosemirror-dev-tools) on the editor of the open work, in a
// development build only. The package is loaded by a dynamic import that sits inside the production check, so a
// production build does not contain it (pm-devtools.production.test.ts). Off unless the build is made with
// NEXT_PUBLIC_DUCTUS_PM_DEVTOOLS=1, so axe and e2e runs of a development build do not see its panel.
import { useEffect } from "react";
import { useLocalEditor } from "@/components/editor/LocalDocument";

type Editor = NonNullable<ReturnType<typeof useLocalEditor>>;

export function PmDevToolsHost() {
  const editor = useLocalEditor();
  return editor ? <PmDevToolsOn editor={editor} /> : null;
}

function PmDevToolsOn({ editor }: { editor: Editor }) {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" && process.env.NEXT_PUBLIC_DUCTUS_PM_DEVTOOLS === "1") {
      let off = () => {};
      let live = true;
      void import("prosemirror-dev-tools").then(({ applyDevTools }) => {
        if (!live || editor.isDestroyed) return;
        off = applyDevTools(editor.view, {});
      });
      return () => { live = false; off(); };
    }
  }, [editor]);
  return null;
}
