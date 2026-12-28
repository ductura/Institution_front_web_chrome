"use client";

// ED-POB-06: the checks card is often hidden. Its live region must stay in the
// accessibility tree without starting a second scan or reading the work aloud.
import type { Editor } from "@tiptap/core";
import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { uputeHr, type UputeSummary } from "./upute-model";

type Props = {
  editor: Pick<Editor, "isFocused" | "isDestroyed" | "state"> | undefined | null;
  doc: Editor["state"]["doc"] | null;
  summary: UputeSummary | null;
};

export function CheckCountAnnouncement({ editor, doc, summary }: Props) {
  const region = useRef<HTMLSpanElement>(null);
  const lastResult = useRef<UputeSummary | null>(null);
  const previous = useRef<number | null>(null);
  useEffect(() => {
    const target = region.current;
    if (!target) return;
    if (!editor || !doc || !summary) {
      lastResult.current = null;
      previous.current = null;
      target.textContent = "";
      return;
    }
    // The card retains the previous result while its worker is busy. A change
    // of document alone cannot make that old answer current again.
    if (lastResult.current === summary) return;
    lastResult.current = summary;
    const count = summary.places + summary.warnings;
    // useSettledDoc already waits for typing to pause. Ignore the first result,
    // a late answer after more typing and changes made while using another tool.
    if (editor.isDestroyed || editor.state.doc !== doc) return;
    const before = previous.current;
    previous.current = count;
    if (before === null || before === count) return;
    target.textContent = editor.isFocused ? uputeHr.findings(count) : "";
  }, [editor, doc, summary]);
  if (typeof document === "undefined") return null;
  return createPortal(<span ref={region} className="visually-hidden" role="status" aria-atomic="true" data-check-count="" />, document.body);
}
