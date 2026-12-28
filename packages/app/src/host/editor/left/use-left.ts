"use client";

// WEB-2126: what the left panel reads from the editor and from this device.
import type { Editor } from "@tiptap/core";
import type { Node as PmNode } from "@tiptap/pm/model";
import { useCallback, useEffect, useState } from "react";

import { numberedHeadings, type NumberedHeading } from "../../../../../editor-core/src/outline/index.ts";
import { currentHeading } from "../../../../../editor-core/src/editor/outline";
import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { TEXT_READ_DELAY_MS, useEditorRead } from "../../../../../../src/components/editor/use-editor-read.ts";
import { chapterHoles, chapterWords } from "./word-counts";
import { keepVariant, readJson, storageKey, writeJson } from "./left-model";

export type Figure = { readonly kind: "table" | "figure" | "footnote"; readonly pos: number; readonly text: string; readonly image?: PmNode };

export type WorkSnapshot = {
  readonly headings: readonly NumberedHeading[];
  readonly words: readonly number[];
  /** "Za provjeru" marks ([?], [izvor]) standing in each chapter's own blocks, in heading order. */
  readonly holes: readonly number[];
  readonly total: number;
  readonly current: number;
  readonly figures: readonly Figure[];
  readonly selected: string;
};

const EMPTY: WorkSnapshot = { headings: [], words: [], holes: [], total: 0, current: -1, figures: [], selected: "" };
const KINDS: Readonly<Record<string, Figure["kind"]>> = { table: "table", image: "figure", footnote: "footnote" };

export { TEXT_READ_DELAY_MS, useEditorRead };

/** Headings, words per chapter, tables, figures and footnotes, as the editor holds them now. */
export function useWorkSnapshot(): WorkSnapshot {
  return useWorkSnapshotOf(useLocalEditor());
}

/** The shared frame also shows an empty outline before a document has been opened. */
export function useWorkSnapshotOf(editor: Editor | null): WorkSnapshot {
  return useEditorRead(editor, snapshotOf, EMPTY);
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
      selected: selection.empty ? "" : doc.textBetween(selection.from, selection.to, "\n"),
    };
  }
}

export function storage(): Storage | null {
  try { return window.localStorage; } catch { return null; }
}

/** Take the exact text to be removed from the current document, even while a panel snapshot is stale.
 * Plain snippets cannot preserve embedded elements, so leave a range containing one in the work. */
export function keepStashRange(editor: Editor, workId: string, { from, to }: { from: number; to: number } = editor.state.selection) {
  const { doc } = editor.state;
  let embedded = false;
  doc.nodesBetween(from, to, node => { if (!node.isText && node.isAtom) embedded = true; });
  if (embedded) return "embedded";
  const text = doc.textBetween(from, to, "\n");
  if (text.trim() === "") return "notKept";
  return keepStashText(workId, text);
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

/** A value kept on this device only, per work. A failed write keeps the value for this visit. Every reader of
 * the same value on the page follows a successful write (ED-37: the dot in the chapter row follows the sheet). */
export function useDeviceValue<T>(kind: string, workId: string, parse: (raw: unknown) => T, fallback: T): [T, (next: T) => boolean] {
  const key = storageKey(kind, workId);
  const [value, setValue] = useState<T>(() => readJson(storage(), key, parse, fallback));
  useDeviceChange(key, () => setValue(readJson(storage(), key, parse, fallback)));
  const set = useCallback((next: T) => {
    setValue(next);
    const written = writeJson(storage(), key, next);
    if (written) announceDeviceChange(key);
    return written;
  }, [key]);
  return [value, set];
}
