"use client";

import { useEffect, useState } from "react";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { PAGED_KEY } from "../paged/paged-plugin";
import { currentPage, pageLabel, readZoomPercent, zoomLabel } from "./page-zoom-model.ts";

/** "Stranica n od m": the page of the caret in the paged sheet; nothing while the sheet is not paged. */
export function PageStatus() {
  const editor = useLocalEditor();
  const [label, setLabel] = useState<string | null>(null);
  useEffect(() => {
    if (!editor) return undefined;
    const read = () => {
      if (editor.isDestroyed) return;
      const drawn = PAGED_KEY.getState(editor.state);
      const next = drawn ? pageLabel(currentPage(drawn.breaks, editor.state.selection.head), drawn.pages) : null;
      setLabel((old) => (old === next ? old : next));
    };
    read();
    editor.on("transaction", read);
    return () => { editor.off("transaction", read); };
  }, [editor]);
  return label === null ? null : <span>{label}</span>;
}

/** "Veličina teksta n %": the reading size the toolbar set on the root (`data-text-size`). */
export function ZoomStatus() {
  const [percent, setPercent] = useState(100);
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setPercent(readZoomPercent(root.dataset.textSize));
    read();
    const watch = new MutationObserver(read);
    watch.observe(root, { attributes: true, attributeFilter: ["data-text-size"] });
    return () => watch.disconnect();
  }, []);
  return <span>{zoomLabel(percent)}</span>;
}
