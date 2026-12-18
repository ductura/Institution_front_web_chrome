"use client";

// ED-OGL-3a: the dialogs of the sample palette that the work page answers itself: "Stil odlomka" (Stil i poravnanje),
// "Redoslijed poglavlja", "Podaci o radu" and "Što vidi mentor?". They run on the real editor and the real work data.
import { useState, useSyncExternalStore } from "react";
import type { Editor } from "@tiptap/react";
import { Button, Dialog } from "@ductura/ui";

import { createTocStore, EMPTY_TOC, canMoveChapter, moveChapterInEditor } from "../../../../../editor-core/src/outline/index.ts";
import { BLOCK_STYLES } from "../../../../../../src/components/editor/EditorToolbarFor";
import { requestDialog, dialogOffered } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { requestWorkHistory } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { useSampleARequest, type SampleADialog } from "../../../../../../src/components/editor/commands/sample-a-request.ts";
import { sampleAHr as t } from "../../../../../../src/components/editor/commands/sample-a.messages.hr.ts";
import styles from "../dialogs-b/DialogsB.module.css";
import { CHEVRON, FILE, Glyph, INFO } from "../dialogs-b/Glyph";

export type WorkFacts = {
  readonly title: string | null;
  readonly author: string | null;
  readonly kind: string | null;
  readonly course: string | null;
  readonly institution: string | null;
  readonly dueAt: string | null;
};

const STYLE_LABEL: Record<string, string> = { paragraph: t.style.text, heading1: t.style.chapter, heading2: t.style.subheading, heading3: t.style.heading3 };

/** The one deadline line: "Rok 12. 1. 2027." from the ISO moment the server gave; nothing when there is none. */
export function dueLine(dueAt: string | null): string | null {
  if (!dueAt) return null;
  const date = new Date(dueAt);
  return Number.isNaN(date.getTime()) ? null : `${t.facts.due} ${date.toLocaleDateString("hr-HR")}`;
}

export function StyleDialog({ editor, onClose }: { editor: Editor | null; onClose: () => void }) {
  const run = (go: (e: Editor) => void) => { if (editor && !editor.isDestroyed) go(editor); onClose(); };
  return (
    <Dialog open sheet title={t.style.title} onClose={onClose} actions={<Button tone="primary" onClick={onClose}>{t.style.close}</Button>}>
      <p className={styles.note}><Glyph d={INFO} />{t.style.note}</p>
      <h3 className={styles.fieldTitle}>{t.style.blocks}</h3>
      <ul className={styles.list}>
        {BLOCK_STYLES.map((style) => (
          <li key={style.key}><button type="button" className={styles.row} onClick={() => run(style.run)}>
            <Glyph d={FILE} /><span className={styles.rowText}><strong>{STYLE_LABEL[style.key] ?? style.label}</strong></span>
          </button></li>
        ))}
        <li><button type="button" className={styles.row} onClick={() => run((e) => { e.chain().focus().toggleNode("quote", "paragraph").run(); })}>
          <Glyph d={FILE} /><span className={styles.rowText}><strong>{t.style.quote}</strong></span>
        </button></li>
      </ul>
      <h3 className={styles.fieldTitle}>{t.style.marks}</h3>
      <ul className={styles.list}>
        <li><button type="button" className={styles.row} onClick={() => run((e) => { e.chain().focus().toggleBold().run(); })}>
          <Glyph d={FILE} /><span className={styles.rowText}><strong>{t.style.bold}</strong></span></button></li>
        <li><button type="button" className={styles.row} onClick={() => run((e) => { e.chain().focus().toggleItalic().run(); })}>
          <Glyph d={FILE} /><span className={styles.rowText}><strong>{t.style.italic}</strong></span></button></li>
        <li><button type="button" className={styles.row} onClick={() => run((e) => { e.chain().focus().toggleNode("bulletItem", "paragraph").run(); })}>
          <Glyph d={FILE} /><span className={styles.rowText}><strong>{t.style.list}</strong></span></button></li>
      </ul>
    </Dialog>
  );
}

export function OrderDialog({ editor, onClose }: { editor: Editor | null; onClose: () => void }) {
  const store = createTocStoreOnce(editor);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  return (
    <Dialog open sheet title={t.order.title} onClose={onClose} actions={<Button tone="primary" onClick={onClose}>{t.order.close}</Button>}>
      {toc.entries.length === 0 ? <p className={styles.note}>{t.order.empty}</p> : (
        <ul className={styles.list}>
          {toc.entries.map((entry) => (
            <li key={entry.key}>
              <span className={styles.rowText}><strong style={{ paddingLeft: `${Math.max(0, entry.level - 1) * 14}px` }}>{`${entry.number} ${entry.title}`.trim() || t.order.unnamed}</strong></span>
              <span>
                <Button tone="quiet" aria-label={`${t.order.up}: ${entry.title}`} disabled={!editor || !canMoveChapter(editor.state, "up", entry.key)}
                  onClick={() => { if (editor) moveChapterInEditor(editor, "up", entry.key); }}>↑</Button>
                <Button tone="quiet" aria-label={`${t.order.down}: ${entry.title}`} disabled={!editor || !canMoveChapter(editor.state, "down", entry.key)}
                  onClick={() => { if (editor) moveChapterInEditor(editor, "down", entry.key); }}>↓</Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className={styles.note}><Glyph d={INFO} />{t.order.note}</p>
    </Dialog>
  );
}

const stores = new WeakMap<Editor, ReturnType<typeof createTocStore>>();
const EMPTY_STORE = { subscribe: () => () => undefined, getSnapshot: () => EMPTY_TOC };
/** One live table of contents per editor, so the snapshot stays the same object between reads. */
function createTocStoreOnce(editor: Editor | null) {
  if (!editor) return EMPTY_STORE;
  let store = stores.get(editor);
  if (!store) { store = createTocStore(editor); stores.set(editor, store); }
  return store;
}

export function FactsDialog({ facts, onClose, onVisibility }: { facts: WorkFacts; onClose: () => void; onVisibility: () => void }) {
  const lines = [facts.author, facts.kind, dueLine(facts.dueAt)].filter((line): line is string => Boolean(line));
  const place = [facts.institution, facts.course].filter((line): line is string => Boolean(line));
  const row = (label: string, go: () => void) => (
    <li><button type="button" className={styles.row} onClick={go}><Glyph d={FILE} /><span className={styles.rowText}><strong>{label}</strong></span><Glyph d={CHEVRON} /></button></li>
  );
  return (
    <Dialog open sheet title={t.facts.title} onClose={onClose} actions={<Button tone="primary" onClick={onClose}>{t.facts.close}</Button>}>
      <div className={styles.box}>
        <strong>{facts.title || t.facts.untitled}</strong>
        {lines.map((line) => <span key={line}>{line}</span>)}
      </div>
      {place.length > 0 && <div className={styles.box}><strong>{t.facts.course}</strong>{place.map((line) => <span key={line}>{line}</span>)}</div>}
      <ul className={styles.list}>
        {dialogOffered("rules") && row(t.facts.rules, () => { onClose(); requestDialog("rules"); })}
        {row(t.facts.history, () => { onClose(); requestWorkHistory(); })}
        {row(t.facts.visibility, onVisibility)}
      </ul>
    </Dialog>
  );
}

export function VisibilityDialog({ onClose, onRole }: { onClose: () => void; onRole: (() => void) | null }) {
  return (
    <Dialog open sheet title={t.visibility.title} onClose={onClose} actions={<Button tone="primary" onClick={onClose}>{t.visibility.close}</Button>}>
      <div className={styles.box}><strong>{t.visibility.sharedTitle}</strong><span>{t.visibility.shared}</span></div>
      <div className={styles.box}><strong>{t.visibility.personalTitle}</strong><span>{t.visibility.personal}</span></div>
      <p className={styles.note}><Glyph d={INFO} />{t.visibility.note}</p>
      {onRole && <ul className={styles.list}><li><button type="button" className={styles.row} onClick={() => { onClose(); onRole(); }}>
        <Glyph d={FILE} /><span className={styles.rowText}><strong>{t.visibility.role}</strong></span><Glyph d={CHEVRON} /></button></li></ul>}
    </Dialog>
  );
}

/** The host: answers the requests of the palette (sample-a-request.ts); mounted once beside the other dialog hosts. */
export function SampleADialogsHost({ facts }: { facts: WorkFacts }) {
  const [open, setOpen] = useState<SampleADialog | null>(null);
  const editor = useLocalEditorIfAny();
  useSampleARequest(setOpen);
  const close = () => setOpen(null);
  const teacher = typeof document === "undefined" ? null : document.querySelector<HTMLAnchorElement>('a[href$="/kako-vidi-nastavnik"]');
  if (open === "style") return <StyleDialog editor={editor} onClose={close} />;
  if (open === "order") return <OrderDialog editor={editor} onClose={close} />;
  if (open === "facts") return <FactsDialog facts={facts} onClose={close} onVisibility={() => setOpen("visibility")} />;
  if (open === "visibility") return <VisibilityDialog onClose={close} onRole={teacher ? () => teacher.click() : null} />;
  return null;
}
