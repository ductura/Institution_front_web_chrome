"use client";

// ED-PROTO-JEDNAKO (L1, L3): "Kopiraj sadržaj rada" (the prototype's ⧉ in the head of "Struktura"). It is what the table
// of contents under the structure did with its copy button; that second list is gone, the function lives here.
// Same text (tocCopyText) and same messages as before; the answer is read out in a status line.
import { useMemo, useState, useSyncExternalStore } from "react";
import { Button } from "@ductura/ui";

import { createTocStore, EMPTY_TOC, type TocEditor } from "../../../../../editor-core/src/outline/index.ts";
import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";

import { tocHr as t } from "./messages.hr";
import { tocCopyText } from "./toc-model";

export function CopyTocButton({ label, title, className }: { label: string; title: string; className?: string }) {
  const editor = useLocalEditor() as unknown as TocEditor | null;
  const store = useMemo(() => createTocStore(editor), [editor]);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
  const copyToc = async () => {
    try {
      await navigator.clipboard.writeText(tocCopyText(toc));
      setCopy("copied");
    } catch {
      setCopy("failed");
    }
  };
  return (
    <>
      <Button tone="quiet" className={className} title={title} aria-label={label} disabled={toc.entries.length === 0} onClick={() => void copyToc()}>
        <span aria-hidden="true">⧉</span>
      </Button>
      <span role="status" className="visually-hidden">{copy === "copied" ? t.copied : copy === "failed" ? t.copyFailed : ""}</span>
    </>
  );
}
