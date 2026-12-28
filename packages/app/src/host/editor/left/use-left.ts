"use client";

// WEB-2126: what the left panel reads from the editor and from this device.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { useCallback, useEffect, useState } from "react";

import { numberedHeadings, type NumberedHeading } from "../../../../../editor-core/src/outline/index.ts";
import { currentHeading } from "../../../../../editor-core/src/editor/outline";
import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { TEXT_READ_DELAY_MS, useEditorRead } from "../../../../../../src/components/editor/use-editor-read.ts";
import { readStashRange, readStashSelection } from "./stash-selection";
import { chapterHoles, chapterWords } from "./word-counts";
import { keepVariant, parseStash, readJson, storageKey, writeJson, type StashItem } from "./left-model";

export type Figure = { readonly kind: "table" | "figure" | "footnote"; readonly pos: number; readonly text: string; readonly image?: PmNode };

export type WorkSnapshot = {
  readonly headings: readonly NumberedHeading[];
  readonly words: readonly number[];
  /** "Za provjeru" marks ([?], [izvor]) standing in each chapter's own blocks, in heading order. */
  readonly holes: readonly number[];
  readonly total: number;
  readonly current: number;
  readonly figures: readonly Figure[];
};

const EMPTY: WorkSnapshot = { headings: [], words: [], holes: [], total: 0, current: -1, figures: [] };
const KINDS: Readonly<Record<string, Figure["kind"]>> = { table: "table", image: "figure", footnote: "footnote" };

export { TEXT_READ_DELAY_MS, useEditorRead };

/** Headings, words per chapter, tables, figures and footnotes, as the editor holds them now. */
export function useWorkSnapshot(): WorkSnapshot {
  return useEditorRead(useLocalEditor(), snapshotOf, EMPTY);
}

// IDE-B11: the panel displays numbered entries. Typing before them changes
// their positions but neither their order nor the displayed text.
type FigureRow = Pick<Figure, "kind" | "text" | "image">;
function sameRows(a: readonly FigureRow[], b: readonly FigureRow[]): boolean {
  return a.length === b.length && a.every((row, i) => row.kind === b[i]!.kind && row.text === b[i]!.text && row.image === b[i]!.image);
}

const figuresOf = (editor: Editor) => snapshotOf(editor).figures;
const figureCountOf = (editor: Editor) => figuresOf(editor).length;

export function useWorkFigures(editor: Editor | null): readonly FigureRow[] {
  return useEditorRead(editor, figuresOf, EMPTY.figures, sameRows);
}

// A click may arrive before the delayed panel read. Resolve the numbered
// entry in the live document, never a saved offset or the first equal label.
export function figurePosition(editor: Editor, rows: readonly FigureRow[], row: FigureRow): number | undefined {
  const current = figuresOf(editor);
  if (!sameRows(rows, current)) return undefined;
  return current[rows.indexOf(row)]?.pos;
}

export function useFigureCount(editor: Editor | null): number {
  return useEditorRead(editor, figureCountOf, 0, Object.is);
}

// About nine parts of the page read the snapshot after each transaction; it is worked out once per editor state.
const snapshots = new WeakMap<object, WorkSnapshot>();

function snapshotOf(instance: Editor): WorkSnapshot {
  const state = instance.state;
  const known = snapshots.get(state);
  if (known) return known;
  const made = readSnapshot(instance);
  snapshots.set(state, made);
  return made;
}

function readSnapshot(instance: Editor): WorkSnapshot {
  {
    const { doc, selection } = instance.state;
    const headings = numberedHeadings(doc);
    const figures: Figure[] = [];
    doc.descendants((node, pos) => {
      const kind = KINDS[node.type.name];
      if (kind) figures.push({ kind, pos, text: node.textContent.slice(0, 80),
        ...(kind === "figure" && node.attrs.attachmentId && node.attrs.attachmentSha256 ? { image: node } : {}),
      });
    });
    const words = chapterWords(doc);
    return {
      headings, words, holes: chapterHoles(doc), total: words.reduce((sum, n) => sum + n, 0), figures,
      current: currentHeading(headings, selection.from),
    };
  }
}

export function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

/** Take the exact text to be removed from the current document, even while a panel snapshot is stale.
 * Plain snippets cannot preserve embedded elements, so leave a range containing one in the work. */
export function keepStashRange(editor: Editor, workId: string, range?: { from: number; to: number }, expected?: string) {
  const part = range ? readStashRange(editor.state.doc, range.from, range.to) : readStashSelection(editor);
  if (part.kind !== "ready") return part.kind === "empty" ? "notKept" : part.kind;
  if (expected !== undefined && part.text !== expected) return "notKept";
  return keepStashText(workId, part.text);
}

export function keepStashText(workId: string, text: string) {
  const store = storage();
  if (!store) return "notKept";
  const key = storageKey("stash", workId);
  const id = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`;
  const result = keepVariant(store, key, { text, id, at: new Date().toISOString() });
  if (result === "kept") announceDeviceChange(key);
  return result;
}

// A storage event can arrive after the click. Match the displayed snippet
// against the current list and preserve every other entry, including extra fields.
export function consumeStashItem(workId: string, item: StashItem, restore?: () => boolean) {
  const key = storageKey("stash", workId);
  const store = storage();
  const current = () => {
    const raw = readJson<unknown>(store, key, (value) => value, null);
    if (!Array.isArray(raw)) return null;
    const items = parseStash(raw);
    if (items.length !== raw.length) return null;
    const index = items.findIndex((entry) => entry.id === item.id && entry.text === item.text && entry.at === item.at);
    return index < 0 ? null : raw.filter((_, i) => i !== index);
  };
  const remaining = current();
  if (!remaining) {
    announceDeviceChange(key);
    return "unavailable";
  }
  if (restore && !restore()) return "restoreFailed";
  // Insertion dispatches editor callbacks that can themselves change storage.
  const next = restore ? current() : remaining;
  const removed = next !== null && writeJson(store, key, next);
  announceDeviceChange(key);
  if (restore) return removed ? "restored" : "restoredOnly";
  return removed ? null : "unavailable";
}

const DEVICE_EVENT = "ductura:device-value";

/** Tells every reader of a device value on this page that `key` was written (ED-37: the chapter row and the sheet). */
export function announceDeviceChange(key: string): void {
  try { window.dispatchEvent(new CustomEvent(DEVICE_EVENT, { detail: key })); } catch { /* no window: nothing listens */ }
}

/** Calls `onChange` when a device value under `key` changes on this page or in another tab. */
export function useDeviceChange(key: string, onChange: () => void): void {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const changed = (e: Event) => {
      const written = e instanceof StorageEvent ? e.key : (e as CustomEvent<string>).detail;
      if (written === key) onChange();
    };
    window.addEventListener(DEVICE_EVENT, changed);
    window.addEventListener("storage", changed);
    return () => { window.removeEventListener(DEVICE_EVENT, changed); window.removeEventListener("storage", changed); };
    // onChange reads the latest storage and needs no identity of its own.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/** A value kept on this device only, per work. A failed write normally keeps the value for this visit. A stash cut requires a saved copy. Every reader of
 * the same value on the page follows a successful write (ED-37: the dot in the chapter row follows the sheet). */
export function useDeviceValue<T>(kind: string, workId: string, parse: (raw: unknown) => T, fallback: T, onFailure: "keep" | "discard" = "keep"): [T, (next: T) => boolean] {
  const key = storageKey(kind, workId);
  const read = () => ({ key, value: readJson(storage(), key, parse, fallback) });
  const [stored, setStored] = useState(read);
  // A reused panel must never expose the previous work's items to the new key's writer.
  if (stored.key !== key) setStored(read());
  useDeviceChange(key, () => setStored(read()));
  const set = useCallback((next: T) => {
    const written = writeJson(storage(), key, next);
    if (written || onFailure === "keep") setStored({ key, value: next });
    if (written) announceDeviceChange(key);
    return written;
  }, [key, onFailure]);
  return [stored.value, set];
}
