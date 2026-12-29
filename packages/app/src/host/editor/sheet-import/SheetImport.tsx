"use client";

// TABLICA-XLSX-CSV-UVOZ-WEB: "Uvezi CSV ili .xlsx" under the sheet. The file is read in the browser (nothing is sent), the
// student sees what was found and what was changed on the way (merged cells split, formulas kept or read as their values, header,
// numbers), chooses the sheet of the file and the sheet of the work to fill, and only "Uvezi" writes. The write goes
// through the page's own onChange, one recordable change after another (see planReplace), so every change is journalled
// as any edit is; if one is refused the report says the import stopped half-way, never that it finished.
import { useLayoutEffect, useId, useRef, useState } from "react";
import { Button, Select } from "@ductura/ui";

import { LoadAlert } from "../../states/States";
import type { SheetDocument } from "../../../../../editor-core/src/sheet/index.ts";
import { sheetImportHr as t } from "./messages.hr";
import { isRefusal, planReplace, type ImportedSheet, type ImportRefusal } from "./model";
import { openImportFile, type FileFailure, type FileLike, type Opened, type SheetResult } from "./read-file";

type Shown =
  | { readonly kind: "idle" }
  | { readonly kind: "reading" }
  | { readonly kind: "failed"; readonly text: string }
  | { readonly kind: "choose-sheet"; readonly fileName: string; readonly book: Extract<Opened, { kind: "workbook" }>; readonly index: number }
  | { readonly kind: "preview"; readonly fileName: string; readonly sheet: ImportedSheet; readonly book: Extract<Opened, { kind: "workbook" }> | null; readonly index: number }
  | { readonly kind: "done"; readonly text: string };

const refusalText = (r: ImportRefusal | { kind: "failed"; reason: FileFailure }): string => {
  if (r.kind === "failed") return t.failed[r.reason];
  if (r.kind === "empty") return t.empty;
  return t.tooLarge[r.limit](r.found, r.allowed);
};

export default function SheetImport({ beforeReplace, getDocument, onChange, readOnly }: {
  beforeReplace: (doc: SheetDocument, wanted: () => boolean) => Promise<boolean>;
  getDocument: () => SheetDocument;
  onChange: (next: SheetDocument) => boolean;
  readOnly: boolean;
}) {
  const [shown, setShown] = useState<Shown>({ kind: "idle" });
  const [target, setTarget] = useState("");
  const [busy, setBusy] = useState(false);
  const [stopped, setStopped] = useState(false);
  const confirming = useRef(false);
  const mounted = useRef(true);
  const latest = useRef(0);
  const input = useRef<HTMLInputElement>(null);
  const fileId = useId();

  useLayoutEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; latest.current += 1; };
  }, []);

  useLayoutEffect(() => {
    if (readOnly) latest.current += 1;
  }, [readOnly]);

  if (readOnly) return <p role="status">{t.readOnly}</p>;

  const reset = () => { setStopped(false); latest.current += 1; setShown({ kind: "idle" }); setBusy(false); if (input.current) input.current.value = ""; };

  async function show(book: Extract<Opened, { kind: "workbook" }>, index: number, mine: number) {
    setShown({ kind: "reading" });
    const result: SheetResult = await book.read(index);
    if (!mounted.current || mine !== latest.current) return;
    if ("kind" in result) setShown({ kind: "failed", text: refusalText(result) });
    else setShown({ kind: "preview", fileName: `${book.fileName} · ${book.sheets[index]!.name}`, sheet: result, book, index });
  }

  async function choose() {
    const file = input.current?.files?.[0];
    if (!file) return;
    setStopped(false);
    const mine = ++latest.current;
    setShown({ kind: "reading" });
    const opened = await openImportFile(file as FileLike);
    if (!mounted.current || mine !== latest.current) return;
    if (opened.kind === "failed") return setShown({ kind: "failed", text: t.failed[opened.reason] });
    if (getDocument().sheets[0] && target === "") setTarget(getDocument().sheets[0]!.id);
    if (opened.kind === "csv") {
      if (isRefusal(opened.result)) return setShown({ kind: "failed", text: refusalText(opened.result) });
      return setShown({ kind: "preview", fileName: opened.fileName, sheet: opened.result, book: null, index: 0 });
    }
    // The first sheet that is not hidden, else the first.
    const first = Math.max(0, opened.sheets.findIndex((s) => !s.hidden));
    if (opened.sheets.length === 1) return void show(opened, first, mine);
    setShown({ kind: "choose-sheet", fileName: opened.fileName, book: opened, index: first });
  }

  async function confirm(sheet: ImportedSheet) {
    if (confirming.current) return;
    const into = doc.sheets.find((s) => s.id === target);
    if (into === undefined) return setShown({ kind: "failed", text: t.noSheet });
    const plan = planReplace(doc, into.id, sheet);
    if (plan === null) return setShown({ kind: "failed", text: t.cannotPlan });
    const mine = latest.current;
    const current = () => mounted.current && latest.current === mine && getDocument() === doc;
    confirming.current = true;
    setBusy(true);
    setStopped(false);
    try {
      const ready = current() && await beforeReplace(doc, current).catch(() => false);
      if (!mounted.current || latest.current !== mine) return;
      if (!ready || !current()) return setStopped(true);
      for (const next of plan) {
        if (!onChange(next)) return setShown({ kind: "failed", text: t.partial });
      }
      setShown({ kind: "done", text: t.done(sheet.rows, sheet.columns, into.name) });
      if (input.current) input.current.value = "";
    } finally {
      confirming.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  const doc = getDocument();
  const sheetOptions = doc.sheets.map((s) => ({ value: s.id, label: s.name }));
  return (
    <section role="group" aria-label={t.groupLabel}>
      <label htmlFor={fileId}>{t.fileLabel}</label>
      <input ref={input} id={fileId} type="file" accept=".csv,.tsv,.txt,.xlsx,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        disabled={busy || shown.kind === "reading"} onChange={() => void choose()} />
      <p>{t.hint}</p>
      {shown.kind === "reading" ? <p role="status">{t.reading}</p> : null}
      {shown.kind === "failed" ? (
        <>
          <LoadAlert body={shown.text} />
          <Button tone="secondary" onClick={reset}>{t.retry}</Button>
        </>
      ) : null}
      {shown.kind === "choose-sheet" ? (
        <>
          <Select label={t.sourceSheet} value={String(shown.index)}
            options={shown.book.sheets.map((s, i) => ({ value: String(i), label: `${s.name}${s.hidden ? t.hiddenSuffix : ""}` }))}
            onChange={(e) => setShown({ ...shown, index: Number(e.target.value) })} />
          <Button onClick={() => void show(shown.book, shown.index, latest.current)}>{t.confirm}</Button>
          <Button tone="quiet" onClick={reset}>{t.cancel}</Button>
        </>
      ) : null}
      {shown.kind === "preview" ? (
        <Preview shown={shown} sheetOptions={sheetOptions} target={target} setTarget={setTarget} busy={busy}
          has={Object.keys((doc.sheets.find((s) => s.id === target) ?? doc.sheets[0])?.cells ?? {}).length}
          name={(doc.sheets.find((s) => s.id === target) ?? doc.sheets[0])?.name ?? ""}
          onConfirm={() => void confirm(shown.sheet)} onCancel={reset}
          onSheet={shown.book !== null && shown.book.sheets.length > 1 ? (index) => void show(shown.book!, index, ++latest.current) : null} />
      ) : null}
      {shown.kind === "preview" && stopped && <p role="alert">{t.stopped}</p>}
      {shown.kind === "done" ? <p role="status">{shown.text}</p> : null}
    </section>
  );
}

function Preview({ shown, sheetOptions, target, setTarget, busy, has, name, onConfirm, onCancel, onSheet }: {
  shown: Extract<Shown, { kind: "preview" }>;
  sheetOptions: { value: string; label: string }[];
  target: string;
  setTarget: (id: string) => void;
  busy: boolean;
  has: number;
  name: string;
  onConfirm: () => void;
  onCancel: () => void;
  onSheet: ((index: number) => void) | null;
}) {
  const { sheet } = shown;
  const n = sheet.notes;
  return (
    <>
      <h3>{t.previewHeading}</h3>
      {onSheet !== null && shown.book !== null ? (
        <Select disabled={busy} label={t.sourceSheet} value={String(shown.index)}
          options={shown.book.sheets.map((s, i) => ({ value: String(i), label: `${s.name}${s.hidden ? t.hiddenSuffix : ""}` }))}
          onChange={(e) => onSheet(Number(e.target.value))} />
      ) : null}
      <p>{t.summary(shown.fileName, sheet.rows, sheet.columns, sheet.filled)}</p>
      <ul>
        {n.header ? <li>{t.header}</li> : null}
        <li>{t.numbers}</li>
        {n.merged > 0 ? <li>{t.merged(n.merged)}</li> : null}
        {n.formulasKept > 0 ? <li>{t.formulasKept(n.formulasKept)}</li> : null}
        {n.formulasAsValues > 0 ? <li>{t.formulasAsValues(n.formulasAsValues)}</li> : null}
        {n.formulasLost > 0 ? <li>{t.formulasLost(n.formulasLost)}</li> : null}
        {n.dates > 0 ? <li>{t.dates(n.dates)}</li> : null}
        {n.errors > 0 ? <li>{t.errors(n.errors)}</li> : null}
        {n.formulaLikeText > 0 ? <li>{t.formulaLike(n.formulaLikeText)}</li> : null}
        {n.legacyEncoding ? <li>{t.legacyEncoding}</li> : null}
      </ul>
      {sheetOptions.length > 1 ? <Select disabled={busy} label={t.targetSheet} value={target} options={sheetOptions} onChange={(e) => setTarget(e.target.value)} /> : null}
      <p role="note">{t.replaces(name, has)}</p>
      <Button busy={busy} onClick={onConfirm}>{busy ? t.confirming : t.confirm}</Button>
      <Button tone="quiet" onClick={onCancel} disabled={busy}>{t.cancel}</Button>
    </>
  );
}
