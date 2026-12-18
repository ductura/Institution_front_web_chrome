"use client";

// A skica opens in the real editor (same schema and `manuscript` sheet as the oglednog rada), but with no Mentor,
// no comments, no sync and no predaja: it is a blank work on this device only. Every change goes to the local
// hash chain (variant B: deleted text is stored only as length plus salted hash, secret stays on the device).
import { Editor } from "@tiptap/core";
import type { Transaction } from "@tiptap/pm/state";
import { useEffect, useRef, useState } from "react";

import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema.ts";
import { appHref } from "../../../../../../src/components/index.ts";
import { skicaText as t } from "./messages.hr";
import type { SkicaStore } from "./store.ts";

export type SkicaChange = { kind: "insert"; at: number; text: string } | { kind: "delete"; at: number; deleted: string };

/** The text changes of one transaction, read from its step maps (before and after documents). */
export function changesOf(tr: Transaction): SkicaChange[] {
  const out: SkicaChange[] = [];
  tr.steps.forEach((step, i) => {
    const before = tr.docs[i]!;
    const after = i + 1 < tr.docs.length ? tr.docs[i + 1]! : tr.doc;
    step.getMap().forEach((oldStart, oldEnd, newStart, newEnd) => {
      if (oldEnd > oldStart) out.push({ kind: "delete", at: oldStart, deleted: before.textBetween(oldStart, oldEnd, "\n") });
      if (newEnd > newStart) out.push({ kind: "insert", at: newStart, text: after.textBetween(newStart, newEnd, "\n") });
    });
  });
  return out.filter((c) => (c.kind === "delete" ? c.deleted.length > 0 : c.text.length > 0));
}

export function SkicaEditor({ store, id, base, now = Date.now }: { store: SkicaStore; id: string; base: string; now?: () => number }) {
  const host = useRef<HTMLDivElement>(null);
  const meta = store.get(id);
  const [title, setTitle] = useState(meta?.title ?? "");

  useEffect(() => {
    const element = host.current;
    if (!element || !store.get(id)) return;
    const saved = store.readText(id);
    let content: unknown;
    try { content = saved === null ? undefined : JSON.parse(saved); } catch { content = undefined; }
    const editor = new Editor({
      element,
      extensions: createEditorExtensionsV4(),
      content: content as never,
      injectCSS: false,
      editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": t.textLabel, class: "manuscript" } },
    });
    editor.on("transaction", ({ transaction }) => {
      if (!transaction.docChanged) return;
      const at = now();
      for (const change of changesOf(transaction)) void store.append(id, change, at);
      store.saveText(id, JSON.stringify(editor.getJSON()), at);
    });
    return () => editor.destroy();
  }, [store, id, now]);

  if (!meta) return <p role="status">{t.notFound}</p>;
  return (
    <div data-skica-editor="">
      <p><a href={appHref(base, "/student/moji-zadaci")}>{t.back}</a></p>
      <label>
        {t.titleLabel}
        <input value={title} onChange={(e) => { setTitle(e.target.value); store.rename(id, e.target.value, now()); }} />
      </label>
      <p>{t.localNote}</p>
      <div ref={host} />
    </div>
  );
}
