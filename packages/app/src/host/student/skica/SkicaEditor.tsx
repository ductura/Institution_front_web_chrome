"use client";

// A skica opens on the editor's own sheet (same schema and `manuscript` text), but with no Mentor, no comments, no sync
// and no predaja: it is a blank work on this device only. How it was written is not recorded, and the page says so.
import { Editor } from "@tiptap/core";
import { Button, TextField } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { createEditorExtensionsV4 } from "../../../../../editor-core/src/editor/schema.ts";
import { appHref } from "../../../../../../src/components/index.ts";
import { trackManuscriptEntry } from "../../../../../../src/components/editor/manuscript-entry";
import { useSheetTheme } from "../../../../../../src/components/shell/useSheetTheme";
import { skicaText as t } from "./messages.hr";
import { SkicaSaver, type SaveState } from "./saver.ts";
import styles from "./Skica.module.css";
import type { SkicaDoc, SkicaStore } from "./store.ts";

type Props = { store: SkicaStore; id: string; base: string; onOpen: (id: string) => void; now?: () => number };

const contentOf = (text: string | null): never => {
  try { return (text === null ? "" : JSON.parse(text)) as never; } catch { return "" as never; }
};

export function SkicaEditor(props: Props) {
  const { store, id, base } = props;
  const [doc, setDoc] = useState<SkicaDoc | null | "loading" | "failed">("loading");
  useEffect(() => {
    let live = true;
    store.read(id).then((read) => { if (live) setDoc(read); }, () => { if (live) setDoc("failed"); });
    return () => { live = false; };
  }, [store, id]);

  return (
    <div className={styles.page} data-skica-editor="">
      <p className={styles.back}><a href={appHref(base, "/student/moji-zadaci")}>{t.back}</a></p>
      {doc === "loading" ? <p role="status">{t.loading}</p>
        : doc === "failed" ? <p role="alert">{t.unavailable}</p>
        : doc === null ? <p role="status">{t.notFound}</p>
        : <Sheet {...props} doc={doc} />}
    </div>
  );
}

const PROBLEM = { full: t.full, unavailable: t.saveUnavailable, conflict: t.conflict, gone: t.gone } as const;

function Sheet({ store, id, doc, onOpen, now = Date.now }: Props & { doc: SkicaDoc }) {
  const host = useRef<HTMLDivElement>(null);
  const saver = useRef<SkicaSaver | null>(null);
  const read = useRef<() => { title: string; text: string }>(() => ({ title: doc.title, text: doc.text ?? "" }));
  const titleNow = useRef(doc.title);
  const [title, setTitle] = useState(doc.title);
  const [state, setState] = useState<SaveState>("saved");
  const [copyFailed, setCopyFailed] = useState(false);
  const theme = useSheetTheme();

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const editor = new Editor({
      element,
      extensions: createEditorExtensionsV4(),
      content: contentOf(doc.text),
      injectCSS: false,
      editorProps: { attributes: { role: "textbox", "aria-multiline": "true", "aria-label": t.textLabel, class: "manuscript" } },
    });
    read.current = () => ({ title: titleNow.current, text: JSON.stringify(editor.getJSON()) });
    const own = new SkicaSaver(store, id, doc.rev, () => read.current(), now, setState);
    saver.current = own;
    // "update", not "transaction": the ids the editor gives to blocks as it opens are no edit, and must not save over another tab.
    editor.on("update", () => own.changed());

    const stopEntry = trackManuscriptEntry(editor.view.dom);

    // Back in this tab with nothing unsaved: show what another tab saved meanwhile, instead of a conflict on the next key.
    const refresh = async () => {
      if (!own.clean) return;
      const newer = await store.read(id).catch(() => null);
      if (!newer || newer.rev <= own.revision || !own.clean || editor.isDestroyed) return;
      editor.commands.setContent(contentOf(newer.text), { emitUpdate: false });
      titleNow.current = newer.title;
      setTitle(newer.title);
      own.adopt(newer.rev);
    };
    const visibility = () => void (document.visibilityState === "hidden" ? own.flush() : refresh());
    const leave = () => void own.flush();
    const ask = (event: BeforeUnloadEvent) => {
      void own.flush();
      if (own.failed) event.preventDefault();
    };
    document.addEventListener("visibilitychange", visibility);
    window.addEventListener("focus", refresh);
    window.addEventListener("pagehide", leave);
    window.addEventListener("beforeunload", ask);
    return () => {
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("beforeunload", ask);
      stopEntry();
      void own.flush();
      editor.destroy();
    };
  }, [store, id, doc, now]);

  const saveAsNew = async () => {
    const { title: name, text } = read.current();
    const made = await store.create(now(), name, text);
    if (made.kind === "created") onOpen(made.id);
    else setCopyFailed(true);
  };
  const problem = state === "saved" || state === "waiting" ? null : state;
  const elsewhere = problem === "conflict" || problem === "gone";

  return (
    <>
      <TextField label={t.titleLabel} value={title} maxLength={200} onChange={(event) => {
        titleNow.current = event.target.value;
        setTitle(event.target.value);
        saver.current?.changed();
      }} />
      <p className={styles.note}>{t.localNote} {t.historyNote}</p>
      {problem ? (
        <div className={styles.problem} role="alert" data-skica-problem={problem}>
          <p>{PROBLEM[problem]}</p>
          {copyFailed && elsewhere && <p>{t.createFailed}</p>}
          <Button tone="secondary" onClick={() => void (elsewhere ? saveAsNew() : saver.current?.flush())}>{elsewhere ? t.saveAsNew : t.retry}</Button>
        </div>
      ) : <p className={styles.note} role="status" data-skica-state={state}>{state === "saved" ? t.saved : t.waiting}</p>}
      <article className={`sheet ${styles.sheet}`} data-sheet-theme={theme}><div ref={host} /></article>
    </>
  );
}
