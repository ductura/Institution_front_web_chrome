"use client";

// ED-OGL-3a: the dialogs of the sample palette that the work page answers itself: "Stil odlomka" (Stil i poravnanje),
// "Redoslijed poglavlja", "Podaci o radu" and "Što vidi mentor?". They run on the real editor and the real work data.
import { useState, useSyncExternalStore, type KeyboardEvent } from "react";
import type { Editor } from "@tiptap/core";
import { Button, Dialog } from "@ductura/ui";

import { createTocStore, EMPTY_TOC, canMoveChapter, moveChapterInEditor } from "../../../../../editor-core/src/outline/index.ts";
import { BLOCK_STYLES, type BlockStyle } from "../../../../../../src/components/editor/EditorToolbarFor";
import { requestDialog, dialogOffered } from "../../../../../../src/components/editor/commands/dialog-request.ts";
import { requestWorkHistory } from "../../../../../../src/components/editor/commands/work-history-event.ts";
import { useLocalEditorIfAny } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { useSampleARequest, type SampleADialog } from "../../../../../../src/components/editor/commands/sample-a-request.ts";
import { sampleAHr as t } from "../../../../../../src/components/editor/commands/sample-a.messages.hr.ts";
import { editorShortcutLabel, editorShortcutUsesMac } from "../../shared/platform/shortcut-platform";
import { useShortcutPlatform } from "../../shared/platform/use-shortcut-platform";
import { ariaKeyShortcuts, displayKeys, SHORTCUTS } from "../shortcuts/shortcut-definitions";
import { ParagraphLayout } from "./ParagraphLayout";
import guide from "./StyleGuide.module.css";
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
type StyleKey = BlockStyle | "quote" | "code";
const STYLE_LABEL: Record<StyleKey, string> = {
  paragraph: t.style.text, heading1: t.style.workTitle, heading2: t.style.chapter,
  heading3: t.style.subchapter, quote: t.style.quote, code: t.style.code,
};

/** The one deadline line: "Rok 12. 1. 2027." from the ISO moment the server gave; nothing when there is none. */
export function dueLine(dueAt: string | null): string | null {
  if (!dueAt) return null;
  const date = new Date(dueAt);
  return Number.isNaN(date.getTime()) ? null : `${t.facts.due} ${date.toLocaleDateString("hr-HR")}`;
}

const BLOCK_ICON: Record<string, GlyphName> = { paragraph: "Pilcrow", heading1: "Heading1", heading2: "Heading2", heading3: "Heading3" };

/** Show a single style only when it applies to the whole selection. */
function selectedStyle(editor: Editor | null): StyleKey | null {
  if (!editor || editor.isDestroyed) return null;
  if (editor.isActive("paragraph")) return "paragraph";
  for (const level of [1, 2, 3] as const) {
    if (editor.isActive("heading", { level })) return `heading${level}`;
  }
  if (editor.isActive("quote")) return "quote";
  if (editor.schema.nodes.codeBlock && editor.isActive("codeBlock")) return "code";
  return null;
}

/** Tab still reaches each button. Arrow keys move the preview without running a command. */
function browseStyles(event: KeyboardEvent<HTMLDivElement>) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
  const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
  const at = buttons.findIndex((b) => b === event.target);
  if (at < 0) return;
  let next: number;
  switch (event.key) {
    case "ArrowRight": case "ArrowDown": next = (at + 1) % buttons.length; break;
    case "ArrowLeft": case "ArrowUp": next = (at + buttons.length - 1) % buttons.length; break;
    case "Home": next = 0; break;
    case "End": next = buttons.length - 1; break;
    default: return;
  }
  event.preventDefault();
  buttons[next]?.focus();
}

/** The sample's "Stil odlomka": the block formats as a card grid, then the text group, in a wide sheet. */
export function StyleDialog({ editor, onClose }: { editor: Editor | null; onClose: () => void }) {
  const [focused, setFocused] = useState<StyleKey | null>(null);
  const [hovered, setHovered] = useState<StyleKey | null>(null);
  const live = !!editor && !editor.isDestroyed;
  const writable = live && editor.isEditable;
  // A work can become locked after the dialog has opened.
  const run = (go: (e: Editor) => void) => {
    if (editor && !editor.isDestroyed && editor.isEditable) go(editor);
    onClose();
  };
  const hasCode = live && !!editor.schema.nodes.codeBlock;
  const mark = (name: string) => live && !!editor.schema.marks[name];
  const current = selectedStyle(editor);
  const shown = hovered ?? focused ?? current;
  const platform = useShortcutPlatform();
  const mac = editorShortcutUsesMac(platform);
  const shortcut = SHORTCUTS.find((item) => item.id === shown);
  const hint = shortcut && editorShortcutLabel(platform, displayKeys(shortcut, false), displayKeys(shortcut, true));
  const styleProps = (key: StyleKey) => ({
    title: STYLE_LABEL[key],
    "aria-current": key === current ? "true" as const : undefined,
    "aria-description": t.style.help[key],
    "aria-keyshortcuts": writable ? ariaKeyShortcuts(key, mac) : undefined,
    onFocus: () => { setHovered(null); setFocused(key); },
    onMouseEnter: () => setHovered(key),
  });
  // Marker, Poveznica and Velika i mala slova open the toolbar's own dialogs; listed only while the toolbar answers.
  const ask = (name: ToolbarPaletteRequest) => run(() => requestToolbarAction(name));
  return (
    <Dialog open sheet wide title={t.style.title} onClose={onClose}>
      <fieldset className={guide.field} disabled={!writable} aria-label={t.style.title}>
        <div className={guide.help}>
          {writable ? shown ? <>
            <span><strong>{STYLE_LABEL[shown]}</strong> · {t.style.help[shown]}</span>
            {hint && <kbd role="img" aria-label={hint.replaceAll("⌘", "Command")}>{hint}</kbd>}
          </> : t.style.choose : t.style.locked}
        </div>
        {live && <ParagraphLayout editor={editor} onClose={onClose} />}
        <div className={`${oglStyles.commands} ${guide.choices}`} role="group" aria-label={t.style.blocks}
          onKeyDown={browseStyles} onMouseLeave={() => setHovered(null)}
          onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setFocused(null); }}>
          {BLOCK_STYLES.map((style) => (
            <Entry key={style.key} icon={BLOCK_ICON[style.key] ?? "Pilcrow"} {...styleProps(style.key)} onClick={() => run(style.run)} />
          ))}
          <Entry icon="Quote" {...styleProps("quote")} onClick={() => run((e) => { e.chain().focus().toggleNode("quote", "paragraph").run(); })} />
          {hasCode ? <Entry icon="CodeXml" {...styleProps("code")} onClick={() => run((e) => { e.chain().focus().toggleNode("codeBlock", "paragraph").run(); })} /> : null}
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
      </fieldset>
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
