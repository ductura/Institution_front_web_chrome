"use client";

import type { Editor } from "@tiptap/core";
import { useState, type ComponentType } from "react";

export type ToolProps = { editor: Editor; workId: string; toast: (text: string, tone?: "error") => void; onClose: () => void };

export const toolNotLoaded = "Alat se nije učitao. Pokušajte ponovno.";

/** A tool's window, loaded on the click that opens it; a failure to load is said in a toast and the editor stays. */
export function useLazyTool(load: () => Promise<{ default: ComponentType<ToolProps> }>, editor: Editor | null, toast: ToolProps["toast"]) {
  const [shown, setShown] = useState<{ Tool: ComponentType<ToolProps>; workId: string } | null>(null);
  const open = (workId: string | null) => {
    if (workId) load().then((m) => setShown({ Tool: m.default, workId }), () => toast(toolNotLoaded, "error"));
  };
  const node = shown && editor
    ? <shown.Tool editor={editor} workId={shown.workId} toast={toast} onClose={() => setShown(null)} />
    : null;
  return { open, node };
}
