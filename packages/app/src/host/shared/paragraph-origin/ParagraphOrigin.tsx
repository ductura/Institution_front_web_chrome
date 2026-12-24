"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, DataTable, type DataTableColumn } from "@ductura/ui";

import { WorkPanel, workPageStyles as styles } from "../work-page/WorkPage";
import { markedTextMessages as mapText } from "../provenance/text-messages.hr";
import { readMarkedText, type TextCall, type TextState } from "../provenance/text-read";
import { paragraphOrigin, type ParagraphRow } from "./model";
import { paragraphOriginMessages as t } from "./messages.hr";

const COLUMNS: readonly DataTableColumn<ParagraphRow>[] = [
  { id: "paragraph", header: t.colParagraph, rowHeader: true, cell: (row) => t.place(row.place, row.opening) },
  { id: "pasted", header: t.colPasted, numeric: true, cell: (row) => t.percent(row.pasted.percent, row.pasted.characters) },
  { id: "unknown", header: t.colUnknown, numeric: true, cell: (row) => t.percent(row.unknown.percent, row.unknown.characters) },
  { id: "unrecorded", header: t.colUnrecorded, numeric: true, cell: (row) => t.percent(row.unrecorded.percent, row.unrecorded.characters) },
];

/**
 * "Nastanak po odlomcima" (NAST-POVIJEST-NASTANKA, B3 first step): per paragraph the share of pasted text, of input
 * without a confirmed source and of text no recorded range covers (named as the map names it), read with the same reads as
 * the provenance map (nothing is written). The teacher's process summary and the student's "Podrijetlo teksta" mount
 * this same component, so both see the same rows (PRODUCT §5 rule 5).
 * Document order only, no sorting, no colour per level; typed text has no share (D-127). A work of somebody else is
 * 404 on the server and "Rad nije pronađen." here.
 */
export default function ParagraphOrigin({ documentId, textCall = readMarkedText }: { documentId: string; textCall?: TextCall }) {
  const [state, setState] = useState<TextState>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    setState({ kind: "loading" });
    textCall(documentId).then((next) => { if (live) setState(next); }, () => { if (live) setState({ kind: "unavailable" }); });
    return () => { live = false; };
  }, [documentId, textCall, attempt]);

  let body: ReactNode;
  if (state.kind === "loading") body = <p className="note" role="status">{t.loading}</p>;
  else if (state.kind === "signedOut") body = <p className="note" role="alert">{t.signedOut}</p>;
  else if (state.kind === "notFound") body = <p className="note" role="alert">{t.notFound}</p>;
  else if (state.kind === "noRanges") body = <p className="note">{t.noRanges}</p>;
  else if (state.kind === "notSubmitted") body = <p className="note">{t.notSubmitted}</p>;
  else if (state.kind === "unavailable") {
    body = <>
      <p className="note" role="alert">{t.unavailable}</p>
      <div className={styles.acts}><Button tone="secondary" onClick={() => setAttempt((n) => n + 1)}>{t.retry}</Button></div>
    </>;
  } else {
    const origin = paragraphOrigin(state.text);
    body = <>
      <p className="meta">{t.revision(origin.revision)} {t.basis}</p>
      {origin.rows.length === 0
        ? <p className="note" data-paragraph-origin-none>{t.none}</p>
        : <DataTable caption={t.caption} columns={COLUMNS} rows={origin.rows} rowKey={(row) => String(row.place)} empty={t.none} />}
      {origin.rows.length > 0 && origin.others > 0 && <p className="meta">{t.others(origin.others)}</p>}
      {origin.rows.some((row) => row.unrecorded.characters > 0) && <p className="meta" data-paragraph-origin-unrecorded>{t.unrecordedNote}</p>}
      {origin.skipped > 0 && <p className="meta">{t.skipped(origin.skipped)}</p>}
    </>;
  }

  return (
    <WorkPanel id="pg-odlomci" title={t.title} level={2} busy={state.kind === "loading"}>
      <p className="note">{t.intro}</p>
      {body}
      <p className="meta">{t.context} <b>{mapText.whoTyped}</b> {mapText.notProof}</p>
    </WorkPanel>
  );
}
