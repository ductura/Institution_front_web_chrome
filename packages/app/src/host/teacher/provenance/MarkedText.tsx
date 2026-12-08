"use client";

import { useId, useState } from "react";
import { Button, DataTable, Skeleton, type DataTableColumn } from "@ductura/ui";

import { workPageStyles as styles } from "../n07/WorkPage";

import { excerpt, nextMark, nextMarkOfKind, originFacts, type Mark, type MarkedBlock, type OriginFact, type Run } from "./marked-text";
import { provenanceText as p } from "./messages.hr";
import type { MarkedPercents } from "./model";
import { percentOfVersion } from "./origin-model";
import type { OriginKind } from "./origin";
import { markedTextMessages as t } from "./text-messages.hr";
import type { TextState } from "./text-read";

/** The line under a marked range, as in the legend: dashed for a paste, double for the Asistent, dotted for an import. */
const LINE: Record<Exclude<OriginKind, "typed">, string | undefined> = {
  pasted_known: styles.pvPaste,
  pasted_unknown: styles.pvPaste,
  assistant_inserted: styles.pvAi,
  assistant_match: styles.pvAi,
  imported_file: styles.pvImp,
};

/**
 * PG-2 "Tekst rada s oznakama podrijetla" (WEB-NF5-KARTA; prototype pgMarkText): the text of the revision the
 * ranges belong to, each marked range with its kind in words next to the line. "Sljedeće lijepljenje ili prijenos"
 * moves the focus to the next mark and says which one it is only then (a status, not a running announcement). The
 * table lists the same marks without line or colour. `origin` off hides the lines and words, as the legend says.
 */
export default function MarkedText({ state, origin, typed, onRetry, percents }: {
  state: TextState; origin: boolean; typed: boolean; onRetry: () => void; percents?: MarkedPercents;
}) {
  const prefix = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [current, setCurrent] = useState(0);
  const [status, setStatus] = useState("");
  if (state.kind === "loading") return <Skeleton label={t.loading} />;
  const sheet = `sheet ${styles.paper} ${origin ? "" : styles.off} ${typed ? styles.typedOn : ""}`;
  const switches = { "data-map-text": "", "data-origin": origin ? "on" : "off", "data-typed": typed ? "on" : "off" };
  if (state.kind === "noRanges") return <div {...switches} className={sheet}><p className="note" role="status">{p.textUnavailable}</p></div>;
  if (state.kind === "notFound") return <p className="note" role="alert">{p.notFound}</p>;
  if (state.kind === "signedOut") return <p className="note" role="alert">{p.signedOut}</p>;
  if (state.kind === "unavailable") {
    return <>
      <p className="note" role="alert">{t.unavailable}</p>
      <div className={styles.acts}><Button tone="secondary" onClick={onRetry}>{t.retry}</Button></div>
    </>;
  }
  const { text } = state;
  const facts = originFacts(text);
  const step = (kind?: OriginKind) => {
    const mark = kind === undefined ? nextMark(current, text.marks.length) : nextMarkOfKind(text.marks, current, kind);
    const target = text.marks[mark - 1];
    if (target === undefined) return;
    setCurrent(mark);
    setStatus(t.markStatus(mark, text.marks.length, target.kind));
    const node = document.getElementById(`${prefix}-m${mark}`);
    node?.scrollIntoView?.({ block: "center" });
    node?.focus();
  };
  const columns: DataTableColumn<Mark>[] = [
    { id: "text", header: t.colText, rowHeader: true, cell: (mark) => excerpt(mark.text) },
    { id: "kind", header: t.colKind, cell: (mark) => t.markLabel(mark.kind, mark.mark) },
    { id: "place", header: t.colPlace, cell: (mark) => t.place(mark.block) },
  ];
  return (
    <div data-marked-text={text.revision}>
      <h3>{t.heading}</h3>
      <p className="meta">{t.revision(text.revision)}</p>
      <FactSentence facts={facts} percents={percents} origin={origin} onShow={step} />
      <div className={styles.acts}>
        <Button tone="secondary" onClick={() => step()} disabled={!origin || text.marks.length === 0} data-next-mark>{t.next}</Button>
      </div>
      <p className="note" role="status" data-mark-status>{status}</p>
      <p className="meta">{t.wordsNote} <b>{t.whoTyped}</b> {t.notProof}</p>
      {text.marks.length === 0 && <p className="note">{t.noMarksInText}</p>}
      <div {...switches} className={sheet}>
        {text.blocks.map((block) => <Block key={block.id} block={block} prefix={prefix} typed={typed} />)}
      </div>
      {text.skipped > 0 && <p className="note">{t.skipped(text.skipped)}</p>}
      <OriginFacts facts={facts} />
      <DataTable caption={t.tableCaption} columns={columns} rows={text.marks} rowKey={(mark) => String(mark.mark)} empty={t.tableEmpty} />
    </div>
  );
}

/**
 * NF-NAS-6 (D-316): above the text, one line per recorded kind with its number of segments and their characters, and
 * a button that moves the focus to the next segment of that kind. Kinds with segments only, typed text never (D-127).
 * The share is the server's percent with its basis (Daniel 8. 12., „Zadrži ih s osnovicom”), never a total of the
 * client. Text without a record has no segments to show and stays in the table below.
 */
function FactSentence({ facts, percents, origin, onShow }: {
  facts: readonly OriginFact[]; percents: MarkedPercents | undefined; origin: boolean; onShow: (kind: OriginKind) => void;
}) {
  const recorded = facts.flatMap((fact) => (fact.kind === null || fact.ranges === null ? [] : [{ kind: fact.kind, ranges: fact.ranges, characters: fact.characters }]));
  if (recorded.length === 0) return null;
  return (
    <div data-fact-sentence>
      <p className="meta">{t.sentenceIntro}</p>
      <ul>
        {recorded.map((fact) => (
          <li key={fact.kind} data-fact-kind={fact.kind}>
            {t.sentence(fact.kind, fact.ranges, fact.characters, shareOf(percents, fact.kind))}{" "}
            <Button tone="secondary" size="small" onClick={() => onShow(fact.kind)} disabled={!origin} data-show-kind={fact.kind}>{t.showSegments(fact.kind)}</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The server percent of a kind with its basis, or nothing when the answer carries none. */
function shareOf(percents: MarkedPercents | undefined, kind: Exclude<OriginKind, "typed">): string | null {
  const percent = percents?.[kind];
  return percent === undefined ? null : percentOfVersion(percent);
}

/**
 * NF-NAS-1 "Kako je tekst ušao, po zapisu": per recorded kind the number of ranges and their length in characters,
 * in the fixed order of the closed list. Counts of the record only: no share, no total, no verdict. Typed text has no
 * row at all (D-127); text without a record has no range count ("—").
 */
function OriginFacts({ facts }: { facts: readonly OriginFact[] }) {
  const columns: DataTableColumn<OriginFact>[] = [
    { id: "way", header: t.colWay, rowHeader: true, cell: (fact) => t.factKind(fact.kind) },
    { id: "ranges", header: t.colRanges, numeric: true, cell: (fact) => fact.ranges ?? t.noCount },
    { id: "characters", header: t.colCharacters, numeric: true, cell: (fact) => fact.characters },
  ];
  return (
    <section data-origin-facts>
      <h4>{t.factsHeading}</h4>
      <p className="meta">{t.factsIntro}</p>
      <DataTable caption={t.factsCaption} columns={columns} rows={facts} rowKey={(fact) => fact.kind ?? "none"} empty={t.factsEmpty} />
    </section>
  );
}

/**
 * A block wholly in typed ranges carries the typed line and words once; in a block of several kinds the typed words
 * stand after each typed range only, so the display never claims more than the record (a paste stays a paste).
 */
function Block({ block, prefix, typed }: { block: MarkedBlock; prefix: string; typed: boolean }) {
  const runs = block.runs.map((run, index) => <Piece key={index} run={run} prefix={prefix} typed={typed && !block.typed} />);
  const typedLabel = typed && block.typed ? <span className={styles.pvLabel} data-typed-label>{t.kind("typed")}</span> : null;
  return block.heading
    ? <h2 data-block={block.id}>{runs}{typedLabel}</h2>
    : <p data-block={block.id} className={block.typed ? styles.pvTyped : undefined}>{runs}{typedLabel}</p>;
}

function Piece({ run, prefix, typed }: { run: Run; prefix: string; typed: boolean }) {
  if (run.kind === "typed") {
    return typed ? <><span data-kind="typed">{run.text}</span><span className={styles.pvLabel} data-typed-label>{t.kind("typed")}</span></> : <>{run.text}</>;
  }
  if (run.kind === null || run.mark === null) return <>{run.text}</>;
  return <>
    <span id={`${prefix}-m${run.mark}`} tabIndex={-1} data-kind={run.kind} className={LINE[run.kind]}>{run.text}</span>
    <span className={styles.pvLabel} data-mark-label>{t.markLabel(run.kind, run.mark)}</span>
  </>;
}
