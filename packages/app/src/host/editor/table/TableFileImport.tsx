"use client";

// "Uvezi CSV ili .xlsx" in the new-table dialog. A file with one sheet goes in at once; a workbook with more asks which.
import { useEffect, useRef, useState, type ReactNode } from "react";

import { OglButton, OglFoot } from "../../../../../../src/components/editor/ogl-modal/OglModal";
import { sheetImportHr } from "../sheet-import/messages.hr.ts";
import { openImportFile, type Opened, type SheetResult } from "../sheet-import/read-file.ts";
import { tableImportHr as t } from "./import.messages.hr.ts";
import { tableFromFile, type ImportedTable } from "./table-import.ts";
import styles from "./TableDialog.module.css";

type Book = Extract<Opened, { kind: "workbook" }>;

/** Draws the dialog's foot: the file button beside the primary one, what it has to say above them. */
export function TableFileImport({ onImport, children }: { onImport: (table: ImportedTable) => void; children: ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  const [reading, setReading] = useState(false);
  const [book, setBook] = useState<Book | null>(null);
  const [refusal, setRefusal] = useState("");
  const latest = useRef(0);
  useEffect(() => () => { latest.current += 1; }, []);

  const take = (result: SheetResult, csv: string | null) => {
    const made = tableFromFile(result, csv);
    if ("refused" in made) setRefusal(made.refused);
    else onImport(made.table);
  };
  const start = () => { setReading(true); setRefusal(""); return ++latest.current; };

  async function choose() {
    const file = input.current?.files?.[0];
    if (!file) return;
    const mine = start();
    setBook(null);
    const opened = await openImportFile(file);
    if (mine !== latest.current) return;
    // The same file can be chosen again after a change in it.
    if (input.current) input.current.value = "";
    if (opened.kind === "workbook" && opened.sheets.length > 1) { setReading(false); setBook(opened); return; }
    if (opened.kind === "workbook") return read(opened, 0);
    setReading(false);
    if (opened.kind === "failed") take(opened, null);
    else take(opened.result, opened.text);
  }

  async function read(from: Book, index: number) {
    const mine = start();
    const result = await from.read(index);
    if (mine !== latest.current) return;
    setReading(false);
    take(result, null);
  }

  return (
    <div data-table-import="">
      {book ? <fieldset className={styles.sheets} disabled={reading}>
        <legend>{t.sheets}</legend>
        {book.sheets.map((sheet, index) => <OglButton key={index} kind="soft" onClick={() => void read(book, index)}>{sheet.name}{sheet.hidden ? t.hidden : ""}</OglButton>)}
      </fieldset> : null}
      {reading ? <p role="status">{sheetImportHr.reading}</p> : null}
      {refusal ? <p role="alert">{refusal}</p> : null}
      <input ref={input} type="file" hidden aria-label={t.fileLabel} onChange={() => void choose()}
        accept=".csv,.tsv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />
      <OglFoot>
        <OglButton kind="quiet" title={t.hint} disabled={reading} onClick={() => input.current?.click()}>{t.choose}</OglButton>
        {children}
      </OglFoot>
    </div>
  );
}
