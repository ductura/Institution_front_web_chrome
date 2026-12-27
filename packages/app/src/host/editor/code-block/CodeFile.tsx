"use client";

import { Button } from "@ductura/ui";
import type { Editor } from "@tiptap/core";
import { useLayoutEffect, useRef, useState } from "react";
import { useImportPoint } from "../import/import-point";
import { importPointHr } from "../import/import-point.messages.hr";
import { insertImported } from "../import/insert-imported";
import styles from "../shell/ogl-dialog.module.css";
import { CODE_FILE_BYTES, codeLines, codeSlice } from "./code-file";
import { CODE_LANGUAGES, isCodeLanguage, type CodeLanguage } from "./highlight";
import { codeBlockHr, codeFileHr as t } from "./messages.hr";

type Props = { editor: Editor; documentId: string; initialLanguage: CodeLanguage | null; onDone: () => void };

export function CodeFile({ editor, documentId, initialLanguage, onDone }: Props) {
  const point = useImportPoint(documentId);
  const [file, setFile] = useState<{ name: string; lines: string[] } | null>(null);
  const [language, setLanguage] = useState(initialLanguage);
  const [includeName, setIncludeName] = useState(false);
  const [from, setFrom] = useState("1");
  const [to, setTo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const latest = useRef(0);
  const saving = useRef(false);
  useLayoutEffect(() => () => { latest.current++; }, [editor, documentId]);

  const choose = async (input: File | undefined) => {
    const mine = ++latest.current;
    setFile(null);
    setError("");
    setIncludeName(false);
    if (!input) return;
    if (input.size > CODE_FILE_BYTES) return setError(t.tooLarge);
    try {
      const lines = codeLines(await input.arrayBuffer());
      if (mine !== latest.current) return;
      if (!lines) return setError(t.invalid);
      setFrom("1");
      setTo(String(lines.length));
      setFile({ name: input.name, lines });
    } catch {
      if (mine === latest.current) setError(t.invalid);
    }
  };

  const slice = file && codeSlice(file.lines, Number(from), Number(to), includeName ? file.name : null, language);
  const apply = async () => {
    if (!slice || "error" in slice || saving.current || editor.isDestroyed || !editor.isEditable) return;
    const before = editor.state.doc;
    const mine = ++latest.current;
    const current = () => mine === latest.current && !editor.isDestroyed && editor.isEditable && editor.state.doc === before;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const stopped = await point(current);
      if (mine !== latest.current) return;
      if (stopped || !current()) return setError(stopped ?? importPointHr.changed);
      if (!insertImported(editor, [slice.content])) return setError(t.refused);
      onDone();
    } catch {
      if (mine === latest.current) setError(t.refused);
    } finally {
      saving.current = false;
      if (mine === latest.current) setBusy(false);
    }
  };

  return <>
    <p className={styles.note}>{t.hint}</p>
    <label className={styles.field}>{t.choose}
      <input type="file" disabled={busy} onChange={(e) => { void choose(e.currentTarget.files?.[0]); }} />
    </label>
    {file && slice && <>
      <p className={styles.note}>{t.count(file.lines.length)}</p>
      <label className={styles.field}>{codeBlockHr.language}
        <select disabled={busy} value={language ?? ""} onChange={(e) => setLanguage(isCodeLanguage(e.target.value) ? e.target.value : null)}>
          <option value="">{codeBlockHr.languageNone}</option>
          {CODE_LANGUAGES.map((value) => <option key={value} value={value}>{codeBlockHr.languageNames[value]}</option>)}
        </select>
      </label>
      <label className={styles.field}>{t.first}
        <input type="number" disabled={busy} min={1} max={file.lines.length} value={from} onChange={(e) => setFrom(e.target.value)} />
      </label>
      <label className={styles.field}>{t.last}
        <input type="number" disabled={busy} min={1} max={file.lines.length} value={to} onChange={(e) => setTo(e.target.value)} />
      </label>
      <label><input type="checkbox" disabled={busy} checked={includeName} onChange={(e) => setIncludeName(e.target.checked)} /> {t.includeName}</label>
      {"error" in slice ? <p role="status">{slice.error}</p> : <>
        <p>{slice.caption}</p>
        <label className={styles.field}>{t.preview}<textarea readOnly rows={6} value={slice.text} data-work-text="" /></label>
        <p className={styles.note}>{importPointHr.note} {t.notice}</p>
        <Button type="button" disabled={busy} onClick={() => { void apply(); }}>{busy ? t.busy : t.confirm}</Button>
      </>}
    </>}
    {error && <p role="alert">{error}</p>}
  </>;
}
