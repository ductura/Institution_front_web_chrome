import { FileInput, RowAction } from "@ductura/ui";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { pdfReaderHr as reader } from "../../pdf-reader/messages.hr";
import { lazyCode } from "../../../lazy-part";
import type { PdfChoice } from "./pdf-source";
import { literatureIoHr as t } from "./messages.hr";
import styles from "./LiteratureIo.module.css";

// The panel frames its buttons; these are text with an arrow (look A).
const bare = { "data-bare": "" };

const pdfSource = lazyCode(() => import("./pdf-source"));

// Load pdf.js only after checking the file. No lookup is requested here.
async function open(bytes: ArrayBuffer, signal: AbortSignal) {
  const { openPdf } = await import("../../../../../../../src/components/editor/sources/proofs/pdf-pages");
  signal.throwIfAborted();
  return openPdf(bytes);
}

export function PdfSourcePreview({ choose, area }: {
  choose: (value: string, file: File) => void;
  /** ED-POB-109: the whole literature takes the drop, not only this closed row. Its windows are left alone. */
  area?: RefObject<HTMLElement | null>;
}) {
  const id = useId();
  const root = useRef<HTMLDetailsElement>(null);
  const active = useRef<AbortController | null>(null);
  const [preview, setPreview] = useState<{ file: File; choices: PdfChoice[] } | null>(null);
  const [picker, setPicker] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => () => active.current?.abort(), []);
  // A long list keeps this row out of sight; what was read from the PDF must be seen.
  useEffect(() => { if (message) root.current?.scrollIntoView?.({ block: "nearest" }); }, [message]);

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
      let code = pdfSource();
      if (code instanceof Promise) code = await code;
      signal.throwIfAborted();
      const { inspectPdf } = code;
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

  // Kept current for the listeners below, which are added once.
  const take = useRef<(files: FileList) => void>(() => {});
  take.current = (files) => {
    const details = root.current!;
    details.open = true;
    void read(files, true);
  };
  useEffect(() => {
    const target = area?.current ?? root.current!;
    // A window opened from the literature; on a phone the whole panel is itself a dialog.
    const inWindow = (event: Event) => {
      const dialog = event.target instanceof Element ? event.target.closest("dialog") : null;
      return dialog !== null && dialog !== target && target.contains(dialog);
    };
    const over = (event: DragEvent) => {
      if (event.dataTransfer?.types.includes("Files") && !inWindow(event)) event.preventDefault();
    };
    const drop = (event: DragEvent) => {
      // Dragged text carries no file and stays the browser's.
      if (!event.dataTransfer?.files.length || inWindow(event)) return;
      // Without this the browser opens the file and leaves the work.
      event.preventDefault();
      event.stopPropagation();
      take.current(event.dataTransfer.files);
    };
    target.addEventListener("dragover", over);
    target.addEventListener("drop", drop);
    return () => {
      target.removeEventListener("dragover", over);
      target.removeEventListener("drop", drop);
    };
  }, [area]);

  return <details ref={root} className={styles.pdf} onToggle={(event) => { if (!event.currentTarget.open) clear(); }}>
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
