"use client";

// ED-71: the Sadržaj box reads the same heading projection as the left panel.
// The lists of tables, figures and listings use the current cross-reference
// targets. Nothing in the box edits the work.
import { useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { Node as PmNode } from "@tiptap/pm/model";
import { NodeSelection, TextSelection } from "@tiptap/pm/state";

import { createTocStore, EMPTY_TOC, goToHeading, type TocEditor } from "../../../../../editor-core/src/outline/index.ts";
import { crossReferenceTargets, type CrossReferenceTarget } from "../../../../../editor-core/src/editor/cross-references";

import { tocHr as t } from "./messages.hr";
import { readSheetToc, sheetTocKey, subscribeSheetToc } from "./sheet-toc";
import styles from "./SheetToc.module.css";

export type SheetTocLine = { readonly key: string; readonly number: string; readonly title: string; readonly level: number };

const ELEMENT_LISTS = [
  { kind: "table", title: t.sheetTables },
  { kind: "image", title: t.sheetImages },
  { kind: "codeBlock", title: t.sheetListings },
] as const;

function elementListsOf(doc: PmNode | null) {
  if (!doc) return [];
  const types = new Map<number, string>();
  doc.forEach((node, pos) => types.set(pos, node.type.name));
  const targets = crossReferenceTargets(doc);
  return ELEMENT_LISTS.map(({ kind, title }) => ({
    title,
    targets: targets.filter((target) => types.get(target.pos) === kind),
  })).filter((list) => list.targets.length > 0);
}

function selectElement(editor: TocEditor, id: string) {
  if (editor.view.isDestroyed) return;
  const { doc, tr } = editor.state;
  const target = crossReferenceTargets(doc).find((candidate) => candidate.id === id);
  if (!target) return;
  const selection = doc.nodeAt(target.pos)?.isTextblock
    ? TextSelection.near(doc.resolve(target.pos + 1))
    : NodeSelection.create(doc, target.pos);
  editor.view.dispatch(tr.setSelection(selection).scrollIntoView());
  if (!editor.isDestroyed) editor.view.focus();
}

function ElementLists({ lists, onSelect }: {
  lists: readonly { title: string; targets: readonly CrossReferenceTarget[] }[];
  onSelect: (id: string) => void;
}) {
  return <>
    {lists.map(({ title, targets }) => (
      <section key={title} aria-label={title} className={styles.elements}>
        <h3 className={styles.title}>{title}</h3>
        <ol className={styles.list}>
          {targets.map((target) => (
            <li key={target.id}>
              <button type="button" className={styles.line} onClick={() => onSelect(target.id)}>
                <span>{target.label === target.text ? `${target.text}. ${t.untitled}` : target.label}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    ))}
  </>;
}

/** The box itself, from its lines; `onSelect` gets the heading's block id. */
export function SheetTocBox({ lines, onSelect, children }: {
  lines: readonly SheetTocLine[];
  onSelect: (key: string) => void;
  children?: ReactNode;
}) {
  return (
    <nav className={styles.box} aria-label={t.sheetLabel} data-sheet-toc="">
      <h2 className={styles.title}>{t.sheetTitle}</h2>
      {lines.length === 0 ? <p className={styles.note}>{t.sheetEmpty}</p> : (
        <ol className={styles.list}>
          {lines.map((line) => (
            <li key={line.key}>
              <button type="button" className={`${styles.line} ${line.level >= 3 ? styles.l3 : line.level === 2 ? styles.l2 : ""}`}
                onClick={() => onSelect(line.key)}>
                <span className={styles.number}>{line.number}.</span>
                <span>{line.title === "" ? t.untitled : line.title}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
      {children}
      <p className={styles.note}>{children ? t.sheetElementsNote : t.sheetNote}</p>
    </nav>
  );
}

/** The box on the sheet, shown only while "Sadržaj na listu" is on for this person and work. */
export function SheetToc({ editor, scope, documentId }: { editor: TocEditor | null; scope: string; documentId: string }) {
  const key = sheetTocKey(scope, documentId);
  const on = useSyncExternalStore(subscribeSheetToc, () => readSheetToc(key), () => false);
  const store = useMemo(() => createTocStore(on ? editor : null), [editor, on]);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  const subscribeDoc = useMemo(() => (listener: () => void) => {
    if (!on || !editor) return () => {};
    editor.on("transaction", listener);
    return () => { editor.off("transaction", listener); };
  }, [editor, on]);
  const doc = useSyncExternalStore(subscribeDoc, () => on ? editor?.state.doc ?? null : null, () => null);
  const lists = useMemo(() => elementListsOf(doc), [doc]);
  if (!on) return null;
  return <SheetTocBox lines={toc.entries} onSelect={(heading) => { if (editor) goToHeading(editor, heading); }}>
    {lists.length > 0 && editor ? <ElementLists lists={lists} onSelect={(id) => selectElement(editor, id)} /> : null}
  </SheetTocBox>;
}
