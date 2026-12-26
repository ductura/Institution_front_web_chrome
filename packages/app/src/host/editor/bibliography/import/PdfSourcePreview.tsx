import { Button, FileInput } from "@ductura/ui";
import { useEffect, useId, useRef, useState } from "react";
import { pdfReaderHr as reader } from "../../pdf-reader/messages.hr";
import { inspectPdf, type PdfChoice } from "./pdf-source";
import { literatureIoHr as t } from "./messages.hr";
import styles from "./LiteratureIo.module.css";

// Load pdf.js only after checking the file. No lookup is requested here.
const open = async (bytes: ArrayBuffer) => (await import("../../../../../../../src/components/editor/sources/proofs/pdf-pages")).openPdf(bytes);

export function PdfSourcePreview({ choose }: { choose: (value: string) => void }) {
  const id = useId();
  const generation = useRef(0);
  const [choices, setChoices] = useState<PdfChoice[]>([]);
  const [picker, setPicker] = useState(0);
  const [message, setMessage] = useState("");
  useEffect(() => () => { generation.current++; }, []);

  function clear(resetPicker = true) {
    if (resetPicker) setPicker((n) => n + 1);
    generation.current++;
    setChoices([]);
    setMessage("");
  }

  async function read(files: FileList, drop = false) {
    clear(drop);
    const mine = generation.current;
    if (files.length !== 1) return setMessage(t.pdfOne);
    setMessage(reader.opening);
    try {
      const result = await inspectPdf(files[0]!, open);
      if (mine !== generation.current) return;
      if (typeof result === "string") return setMessage(reader[result]);
      setChoices(result);
      setMessage(result.length ? t.pdfCheck : t.pdfMissing);
    } catch {
      if (mine === generation.current) setMessage(reader.openFailed);
    }
  }

  return <details className={styles.pdf} onDragOver={(event) => {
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
      {choices.map(({ kind, value }) => <div key={kind + value}>
        <p>{value}</p>
        <Button tone="quiet" aria-label={kind === "doi" ? `${t.pdfUseDoi} ${value}` : undefined}
          onClick={() => { clear(); choose(value); }}>
          {kind === "title" ? t.pdfUseTitle : t.pdfUseDoi}
        </Button>
      </div>)}
      {message && <Button tone="quiet" onClick={() => clear()}>{t.pdfClear}</Button>}
    </div>
  </details>;
}
