import { FileInput, RowAction } from "@ductura/ui";
import { useEffect, useId, useRef, useState } from "react";
import { pdfReaderHr as reader } from "../../pdf-reader/messages.hr";
import { inspectPdf, type PdfChoice } from "./pdf-source";
import { literatureIoHr as t } from "./messages.hr";
import styles from "./LiteratureIo.module.css";

// The panel frames its buttons; these are text with an arrow (look A).
const bare = { "data-bare": "" };

// Load pdf.js only after checking the file. No lookup is requested here.
async function open(bytes: ArrayBuffer, signal: AbortSignal) {
  const { openPdf } = await import("../../../../../../../src/components/editor/sources/proofs/pdf-pages");
  signal.throwIfAborted();
  return openPdf(bytes);
}

export function PdfSourcePreview({ choose }: { choose: (value: string, file: File) => void }) {
  const id = useId();
  const active = useRef<AbortController | null>(null);
  const [preview, setPreview] = useState<{ file: File; choices: PdfChoice[] } | null>(null);
  const [picker, setPicker] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => () => active.current?.abort(), []);

  function clear(resetPicker = true) {
    if (resetPicker) setPicker((n) => n + 1);
    active.current?.abort();
    active.current = null;
    setPreview(null);
    setMessage("");
  }

  async function read(files: FileList, drop = false) {
    clear(drop);
    if (files.length !== 1) return setMessage(t.pdfOne);
    // The drop store and picker may be cleared while the reader is loading.
    const file = files[0]!;
    const controller = new AbortController();
    active.current = controller;
    const { signal } = controller;
    setMessage(reader.opening);
    try {
      const result = await inspectPdf(file, (bytes) => open(bytes, signal), signal);
      if (signal.aborted) return;
      if (typeof result === "string") return setMessage(reader[result]);
      if (result.length) setPreview({ file, choices: result });
      setMessage(result.length ? t.pdfCheck : t.pdfMissing);
    } catch {
      if (!signal.aborted) setMessage(reader.openFailed);
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  return <details className={styles.pdf} onToggle={(event) => { if (!event.currentTarget.open) clear(); }} onDragOver={(event) => {
    if (event.dataTransfer.types.includes("Files")) event.preventDefault();
  }} onDrop={(event) => {
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.open = true;
    void read(event.dataTransfer.files, true);
  }}>
    <summary>{t.pdfDrop}</summary>
    <div className={styles.stack}>
      <p>{t.pdfHint}</p>
      <label htmlFor={id}>{reader.pickFile}</label>
      <FileInput key={picker} id={id} accept=".pdf,application/pdf" onChange={(event) => {
        if (event.currentTarget.files?.length) void read(event.currentTarget.files);
        event.currentTarget.value = "";
      }} />
      <p role="status">{message}</p>
      {preview?.choices.map(({ kind, value }) => <div key={kind + value}>
        <p>{value}</p>
        <RowAction marks={bare} label={kind === "doi" ? `${t.pdfUseDoi} ${value}` : undefined}
          onClick={() => { clear(); choose(value, preview.file); }}>
          {kind === "title" ? t.pdfUseTitle : t.pdfUseDoi}
        </RowAction>
      </div>)}
      {message && <div><RowAction marks={bare} onClick={() => clear()}>{t.pdfClear}</RowAction></div>}
    </div>
  </details>;
}
