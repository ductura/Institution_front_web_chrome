"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Button, type DataTableColumn } from "@ductura/ui";

import { replayLink } from "../replay-entry/entry";
import { WorkPanel, workPageStyles as styles } from "../work-page/WorkPage";
import { markedTextMessages as mapText } from "../provenance/text-messages.hr";
import { readMarkedText, type TextCall, type TextState } from "../provenance/text-read";
import { paragraphOrigin, type ParagraphRow } from "./model";
import { paragraphOriginMessages as t } from "./messages.hr";
import { RuledTable } from "../ruled-table/RuledTable";
import own from "./ParagraphOrigin.module.css";

const WAYS = [["pasted", t.colPasted], ["unknown", t.colUnknown], ["unrecorded", t.colUnrecorded]] as const;

/** One paragraph as a line: the part of each way in its own pattern, the rest plain. The figures stand beside it. */
function Strip({ row }: { row: ParagraphRow }) {
  let at = 0;
  return (
    <svg className={own.strip} viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
      <rect className={own.rest} width="100" height="8" />
      {WAYS.map(([way]) => {
        if (row[way].characters === 0) return null;
        const width = Math.max(1, (row[way].characters / Math.max(1, row.characters)) * 100);
        const x = at;
        at += width;
        return <rect key={way} data-way={way} x={x} width={width} height="8" />;
      })}
    </svg>
  );
}

/** `href` gives the replay of a paragraph; null where the page offers none. */
const columns = (href: (row: ParagraphRow) => string | null): readonly DataTableColumn<ParagraphRow>[] => [
  { id: "paragraph", header: t.colParagraph, rowHeader: true, cell: (row) => {
    const to = href(row), name = t.place(row.place, row.opening);
    return <>{to === null ? name : <a href={to}>{name}</a>}<Strip row={row} /></>;
  } },
  ...WAYS.map(([way, header]): DataTableColumn<ParagraphRow> => ({ id: way, header, numeric: true, cell: (row) => t.percent(row[way].percent, row[way].characters) })),
];

/**
 * "Nastanak po odlomcima" (NAST-POVIJEST-NASTANKA, B3 first step): per paragraph the share of pasted text, of input
 * without a confirmed source and of text no recorded range covers (named as the map names it), read with the same reads as
 * the provenance map (nothing is written). The teacher's process summary and the student's "Podrijetlo teksta" mount
 * this same component, so both see the same rows (PRODUCT §5 rule 5).
 * Document order only, no sorting; a colour names the way of input, never a level; typed text has no share (D-127). A work of somebody else is
 * 404 on the server and "Rad nije pronađen." here.
 */
export default function ParagraphOrigin({ documentId, textCall = readMarkedText, panel = true, replayHref = null }: {
  documentId: string; textCall?: TextCall; panel?: boolean;
  /** Given: each row leads to its paragraph in the replay. */
  replayHref?: string | null;
}) {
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
    const origin = paragraphOrigin(state.text), { blocks } = state.text;
    const paragraphHref = (row: ParagraphRow) => {
      const id = blocks[row.place - 1]?.id;
      return replayHref === null || !id ? null : replayLink(replayHref, "summary", { kind: "paragraph", id });
    };
    body = <>
      <p className="meta">{t.revision(origin.revision)} {t.basis}</p>
      {origin.rows.length === 0
        ? <p className="note" data-paragraph-origin-none>{t.none}</p>
        : <div className={own.rows}><RuledTable caption={t.caption} columns={columns(paragraphHref)} rows={origin.rows} rowKey={(row) => String(row.place)} empty={t.none} /></div>}
      {origin.rows.length > 0 && origin.others > 0 && <p className="meta">{t.others(origin.others)}</p>}
      {origin.rows.some((row) => row.unrecorded.characters > 0) && <p className="meta" data-paragraph-origin-unrecorded>{t.unrecordedNote}</p>}
      {origin.skipped > 0 && <p className="meta">{t.skipped(origin.skipped)}</p>}
    </>;
  }

  const content = <>
    <p className="note">{t.intro}</p>
    {body}
    <p className="meta">{t.context} <b>{mapText.whoTyped}</b> {mapText.notProof}</p>
  </>;
  if (panel) return <WorkPanel id="pg-odlomci" title={t.title} level={2} busy={state.kind === "loading"}>{content}</WorkPanel>;
  return <section aria-labelledby="pg-odlomci" aria-busy={state.kind === "loading" || undefined}><h2 id="pg-odlomci">{t.title}</h2>{content}</section>;
}
