"use client";

import { useRef, useState } from "react";
import { PDF_MAX_BYTES } from "../pdf-reader/reader-model";
import { checkLargeFormat, type CheckId, type Report } from "./large-format";
import { largeFormatText as t } from "./large-format.messages.hr";
import styles from "./PdfExport.module.css";

type Shown = { kind: "idle" | "reading" | "failed" | "too-big" } | { kind: "ready"; report: Report; read: number; total: number };

/** TEH-117: the student picks the PDF of a drawing and sees what to fix before printing it on A3 or A2. */
export default function LargeFormatCheck() {
  const [shown, setShown] = useState<Shown>({ kind: "idle" });
  const latest = useRef(0);

  async function check(file: File) {
    const mine = (latest.current += 1);
    if (file.size > PDF_MAX_BYTES) return setShown({ kind: "too-big" });
    setShown({ kind: "reading" });
    try {
      const { readPdfFacts } = await import("../../../../../../src/components/editor/sources/proofs/pdf-facts");
      const { pages, total } = await readPdfFacts(await file.arrayBuffer());
      if (mine === latest.current) setShown({ kind: "ready", report: checkLargeFormat(pages), read: pages.length, total });
    } catch {
      if (mine === latest.current) setShown({ kind: "failed" });
    }
  }

  return (
    <details className={styles.large}>
      <summary>{t.open}</summary>
      <label>
        {t.file}
        <input type="file" accept="application/pdf,.pdf" onChange={(e) => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = "";
          if (file) void check(file);
        }} />
      </label>
      <p>{t.local}</p>
      {shown.kind === "reading" && <p role="status">{t.reading}</p>}
      {shown.kind === "failed" && <p role="alert">{t.failed}</p>}
      {shown.kind === "too-big" && <p role="alert">{t.tooBig}</p>}
      {shown.kind === "ready" && <div role="status">
        {shown.read < shown.total && <p>{t.partial(shown.read, shown.total)}</p>}
        {shown.report.sheets.length === 0 ? <p>{t.none}</p> : <>
          <table>
            <thead><tr><th scope="col">{t.check}</th><th scope="col">{t.result}</th></tr></thead>
            <tbody>
              {(["lines", "grey", "margins", "fonts"] as const satisfies readonly CheckId[]).map((id) => (
                <tr key={id} data-check={id} data-failed={shown.report.failed[id].length > 0 || undefined}>
                  <th scope="row">{t[id]}</th>
                  <td>{shown.report.failed[id].join(", ") || t.ok}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.report.fitted.map((f) => <p key={f.name}>{t.fit(f.name, f.percent)}</p>)}
        </>}
      </div>}
    </details>
  );
}
