"use client";

// ED-OGL-3a: the dialogs of the sample palette that the work page answers itself: "Stil odlomka" (Stil i poravnanje),
// "Redoslijed poglavlja", "Podaci o radu" and "Što vidi mentor?". They run on the real editor and the real work data.
import { useState, useSyncExternalStore } from "react";
import type { Editor } from "@tiptap/core";
import { Button, Dialog } from "@ductura/ui";

import { createTocStore, EMPTY_TOC, canMoveChapter, moveChapterInEditor } from "../../../../../editor-core/src/outline/index.ts";
import { BLOCK_STYLES } from "../../../../../../src/components/editor/EditorToolbarFor";
import { requestDialog, dialogOffered } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { requestWorkHistory } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { useSampleARequest, type SampleADialog } from "../../../../../../src/components/editor/commands/sample-a-request.ts";
import { sampleAHr as t } from "../../../../../../src/components/editor/commands/sample-a.messages.hr.ts";
import styles from "../dialogs-b/DialogsB.module.css";
import oglStyles from "../shell/ogl-dialog.module.css";
import { Entry, Note } from "../shell/sample-parts";
import type { GlyphName } from "../shell/sample-icons";
import { CHEVRON, FILE, Glyph, INFO } from "../dialogs-b/Glyph";
import { requestToolbarAction, toolbarActionOffered, type ToolbarPaletteRequest } from "../toolbar/palette-request";
import { ORDERED_ITEM } from "../../../../../editor-core/src/lists/ordered-item";

export type WorkFacts = {
  readonly title: string | null;
  readonly author: string | null;
  readonly kind: string | null;
  readonly course: string | null;
  readonly institution: string | null;
  readonly dueAt: string | null;
};

// The levels as this editor's schema has them (heading 1 the work's title, 2 the chapter, 3 the subchapter, ED-31),
// with the toolbar button's names, so the card chosen here is the name the button then shows.
const STYLE_LABEL: Record<string, string> = { paragraph: t.style.text, heading1: t.style.workTitle, heading2: t.style.chapter, heading3: t.style.subchapter };

/** The one deadline line: "Rok 12. 1. 2027." from the ISO moment the server gave; nothing when there is none. */
export function dueLine(dueAt: string | null): string | null {
  if (!dueAt) return null;
  const date = new Date(dueAt);
  return Number.isNaN(date.getTime()) ? null : `${t.facts.due} ${date.toLocaleDateString("hr-HR")}`;
}

const BLOCK_ICON: Record<string, GlyphName> = { paragraph: "Pilcrow", heading1: "Heading1", heading2: "Heading2", heading3: "Heading3" };

/** The sample's "Stil odlomka": the block formats as a card grid, then the text group, in a wide sheet. */
export function StyleDialog({ editor, onClose }: { editor: Editor | null; onClose: () => void }) {
  const run = (go: (e: Editor) => void) => { if (editor && !editor.isDestroyed) go(editor); onClose(); };
  const live = !!editor && !editor.isDestroyed;
  const hasCode = live && !!editor.schema.nodes.codeBlock;
  const mark = (name: string) => live && !!editor.schema.marks[name];
  // Marker, Poveznica and Velika i mala slova open the toolbar's own dialogs; listed only while the toolbar answers.
  const ask = (name: ToolbarPaletteRequest) => { onClose(); requestToolbarAction(name); };
  return (
    <Dialog open sheet wide title={t.style.title} onClose={onClose}>
      <div className={oglStyles.commands}>
        {BLOCK_STYLES.map((style) => (
          <Entry key={style.key} icon={BLOCK_ICON[style.key] ?? "Pilcrow"} title={STYLE_LABEL[style.key] ?? style.label} onClick={() => run(style.run)} />
        ))}
        <Entry icon="Quote" title={t.style.quote} onClick={() => run((e) => { e.chain().focus().toggleNode("quote", "paragraph").run(); })} />
        {hasCode ? <Entry icon="CodeXml" title={t.style.code} onClick={() => run((e) => { e.chain().focus().toggleNode("codeBlock", "paragraph").run(); })} /> : null}
      </div>
      <h3 className={oglStyles.group}>{t.style.marks}</h3>
      {/* The sample's group('Tekst', 'bold italic underline strike highlight clean list number sub sup link transform'),
          the same card grid; a tool this work's schema or toolbar does not have is left out. */}
      <div className={oglStyles.commands}>
        <Entry icon="Bold" title={t.style.bold} onClick={() => run((e) => { e.chain().focus().toggleBold().run(); })} />
        <Entry icon="Italic" title={t.style.italic} onClick={() => run((e) => { e.chain().focus().toggleItalic().run(); })} />
        {mark("underline") ? <Entry icon="Underline" title={t.style.underline} onClick={() => run((e) => { e.chain().focus().toggleMark("underline").run(); })} /> : null}
        {mark("strike") ? <Entry icon="Strikethrough" title={t.style.strike} onClick={() => run((e) => { e.chain().focus().toggleMark("strike").run(); })} /> : null}
        {toolbarActionOffered("marker") ? <Entry icon="Highlighter" title={t.style.marker} onClick={() => ask("marker")} /> : null}
        <Entry icon="RemoveFormatting" title={t.style.clean} onClick={() => run((e) => { e.chain().focus().unsetAllMarks().run(); })} />
        <Entry icon="List" title={t.style.list} onClick={() => run((e) => { e.chain().focus().toggleNode("bulletItem", "paragraph").run(); })} />
        {live && editor.schema.nodes[ORDERED_ITEM] ? <Entry icon="ListOrdered" title={t.style.number} onClick={() => run((e) => { e.chain().focus().toggleNode(ORDERED_ITEM, "paragraph").run(); })} /> : null}
        {mark("subscript") ? <Entry icon="Subscript" title={t.style.sub} onClick={() => run((e) => { e.chain().focus().toggleMark("subscript").run(); })} /> : null}
        {mark("superscript") ? <Entry icon="Superscript" title={t.style.sup} onClick={() => run((e) => { e.chain().focus().toggleMark("superscript").run(); })} /> : null}
        {toolbarActionOffered("link") ? <Entry icon="Link" title={t.style.link} onClick={() => ask("link")} /> : null}
        {toolbarActionOffered("caseMenu") ? <Entry icon="CaseSensitive" title={t.style.transform} onClick={() => ask("caseMenu")} /> : null}
      </div>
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
