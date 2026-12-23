"use client";

// ED-OGL-24: the sample's `toc` ("Sadržaj pri izvozu", tools.js): the note that the list is made again at every export,
// then one row per heading with its number, a row jumping to the heading. The numbers are those of createTocStore, the
// one chapter projection the left panel, the sheet and the export read, so the list shows what the export will carry.
import { useMemo, useState, useSyncExternalStore } from "react";

import { createTocStore, EMPTY_TOC, goToHeading, type TocEditor } from "../../../../../editor-core/src/outline/index.ts";
import { OglEmpty, OglModal, OglNote } from "@/components/editor/ogl-modal/OglModal";

import { OglGlyph } from "../ogl-naredbe-b/OglRow";
import views from "../ogl-naredbe-b/OglViews.module.css";
import { tocHr as t } from "./messages.hr";
import { useTocExportRequest } from "./toc-export-request";

/** One row of the dialog: the number and the title, "Bez naslova" for an empty heading. */
export function exportTocLine(number: string, title: string): string {
  return `${number} ${title.trim() || t.untitled}`.trim();
}

export function ExportTocDialog({ editor }: { editor: TocEditor | null }) {
  const [open, setOpen] = useState(false);
  useTocExportRequest(() => setOpen(true), editor !== null);
  if (!open || !editor) return null;
  return <ExportTocBody editor={editor} onClose={() => setOpen(false)} />;
}

function ExportTocBody({ editor, onClose }: { editor: TocEditor; onClose: () => void }) {
  const store = useMemo(() => createTocStore(editor), [editor]);
  const toc = useSyncExternalStore(store.subscribe, store.getSnapshot, () => EMPTY_TOC);
  return (
    <OglModal title={t.exportTitle} onClose={onClose}>
      <OglNote>{t.exportNote}</OglNote>
      {toc.entries.length === 0
        ? <OglEmpty>{t.sheetEmpty}</OglEmpty>
        : toc.entries.map((entry) => (
            <button key={entry.key} type="button" className={views.row} onClick={() => { onClose(); goToHeading(editor, entry.key); }}>
              <OglGlyph name="ArrowRight" size={17} /><span>{exportTocLine(entry.number, entry.title)}</span>
            </button>
          ))}
    </OglModal>
  );
}
