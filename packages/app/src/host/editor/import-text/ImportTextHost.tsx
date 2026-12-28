"use client";

// ED-CIJELI (C-04): "Uvoz postojećeg teksta" by paste. The dialog (declaration is mandatory) was built but never
// mounted; the text goes at the end of the open work with the `imported` mark, and only while the work is editable.
import { useEffect, useRef, useState } from "react";

import { useLocalEditor } from "../../../../../../src/components/editor/LocalDocument.tsx";
import { ImportTextDialog } from "../../../../../../src/components/editor/import/ImportTextDialog.tsx";
import { importMessages } from "../../../../../../src/components/editor/import/messages.hr.ts";
import type { TextImport } from "../../../../../../src/components/editor/import/text-import.ts";
import { useStudentToast } from "../../student/toast/StudentToasts";

import { useImportPoint } from "../import/import-point";
import { importPointHr } from "../import/import-point.messages.hr";
import { insertImported } from "../import/insert-imported";
import { importTextContent } from "./import-text-content";
import { IMPORT_TEXT_REQUEST } from "./import-text-request";

export function ImportTextHost({ workId }: { workId: string }) {
  const editor = useLocalEditor();
  const toast = useStudentToast();
  const [open, setOpen] = useState(false);
  const point = useImportPoint(workId);
  /** Closing the dialog while the earlier state is being kept gives the import up. */
  const run = useRef(0);

  useEffect(() => {
    const asked = (event: Event) => {
      if (workId === "" || !editor || editor.isDestroyed || !editor.isEditable) return;
      // `importTextContent()` emits the `imported` mark, which only schema v4 registers (v1-v3 works cannot take it).
      if (!editor.schema.marks.imported) return;
      event.preventDefault();
      setOpen(true);
    };
    document.addEventListener(IMPORT_TEXT_REQUEST, asked);
    return () => { run.current += 1; document.removeEventListener(IMPORT_TEXT_REQUEST, asked); };
  }, [editor, workId]);

  if (!open || !editor) return null;
  const onImport = async (result: TextImport): Promise<boolean | string> => {
    const mine = ++run.current;
    const stopped = await point(() => mine === run.current);
    if (mine !== run.current) return false;
    if (stopped) return stopped;
    if (editor.isDestroyed || !editor.isEditable || !editor.schema.marks.imported) return false;
    let inserted = false;
    try { inserted = insertImported(editor, importTextContent(result)); } catch { inserted = false; }
    if (inserted) toast(importMessages.done(result.words));
    return inserted;
  };
  return <ImportTextDialog onImport={onImport} extraNote={importPointHr.note} onClose={() => { run.current += 1; setOpen(false); }} />;
}
