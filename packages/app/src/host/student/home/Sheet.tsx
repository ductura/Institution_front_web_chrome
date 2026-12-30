"use client";

import { useEffect, useState } from "react";

import type { Cover, Paper, PaperReader } from "../read/paper";
import { excerpt, type PaperBlock } from "../read/paper-text";
import type { Skica } from "../skica/use-skice";
import { protoDateTime } from "./format";
import { homeText as t } from "./messages.hr";
import type { TaskRow } from "./model";
import { zagrebDayOf } from "./week";
import styles from "../look/look.module.css";

/** One read for the task that is shown; undefined while it is read. An answer for another task is never shown. */
function useRead<T>(key: string | null, read: () => Promise<T | null>): T | null | undefined {
  const [kept, setKept] = useState<{ key: string; value: T | null } | null>(null);
  useEffect(() => {
    if (key === null) return;
    let live = true;
    void read().then((value) => { if (live) setKept({ key, value }); });
    return () => { live = false; };
    // The key says what is read.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return key === null ? null : kept?.key === key ? kept.value : undefined;
}

/** The excerpt is a picture of the text, so assistive technology is not read half a page. */
function Lines({ blocks, caret = false, language }: { blocks: readonly PaperBlock[]; caret?: boolean; language?: string }) {
  return (
    <span className={styles.in} aria-hidden="true" lang={language}>
      {blocks.map((block, i) => (
        <span key={i} className={block.kind === "h" ? styles.h : styles.p}>{block.text}{caret && i === blocks.length - 1 ? <span className={styles.caret} /> : null}</span>
      ))}
      {caret && blocks.length === 0 ? <span><span className={styles.caret} /></span> : null}
    </span>
  );
}

function CoverPage({ row, cover }: { row: TaskRow; cover: Cover | null }) {
  const [year, month] = (zagrebDayOf(row.dueAt) ?? "").split("-");
  return (
    <span className={styles.cover} aria-hidden="true">
      <span>{cover === null ? row.course : <>{cover.faculty}<small>{row.course}</small></>}</span>
      <span className={styles.t}>{row.title}</span>
      <span>{cover?.author}{month ? <small>{t.mz.months[Number(month) - 1]!.toLowerCase()} {year}.</small> : null}</span>
    </span>
  );
}

const paper = (...names: (string | undefined)[]) => [styles.paper, ...names].join(" ");

/** The sheet of the chosen task: its text where the writing stopped, a cover, the notice, the comment or the submitted work. */
export function TaskSheet({ row, reader, href }: { row: TaskRow; reader: PaperReader; href: string }) {
  const from = row.kind === "rad" && !row.revision ? "end" : "start";
  const written = row.kind === "rad" || row.kind === "predano";
  const text = useRead<Paper>(written ? `${from}:${row.id}` : null, () => reader.text(row.id, from));
  const blank = !written || text === null || text?.blocks.length === 0;
  const cover = useRead<Cover>(row.kind !== "obavijest" && blank ? row.id : null, () => reader.cover(row.id));
  // The main button beside the sheet leads to the same place, so the sheet itself is only a larger target for the pointer.
  const over = <a className={styles.over} href={href} tabIndex={-1} aria-hidden="true" />;
  if (row.kind === "obavijest") {
    const [first, ...rest] = t.mz.noticeSheet.lines;
    return (
      <div className={paper(styles["from-top"])} data-sheet="notice">
        <div className={styles.in}>
          <span className={styles.h}>{t.mz.noticeSheet.heading}</span><span>{first}</span>
          {rest.map((line) => <span key={line} className={styles.para}>{line}</span>)}
        </div>{over}
      </div>
    );
  }
  const comment = row.revision?.comment?.trim();
  const tail = from === "end" && text != null && !text.short;
  return (
    <div className={paper(tail ? styles.fade : styles["from-top"], comment ? styles.noted : undefined, !blank && from === "start" ? styles.cut : undefined)} data-sheet={blank ? "cover" : "text"}>
      {blank ? <CoverPage row={row} cover={cover ?? null} /> : text === undefined ? <span className={styles.in}>Učitavanje rada…</span> : <Lines blocks={text!.blocks} caret={from === "end"} language={text!.language} />}
      {comment ? <div className={styles.note}><b>{t.mz.teacher}</b><p>{comment}</p></div> : null}
      {row.kind === "predano" ? (
        <div className={styles.stamp}>{t.mz.stamp}{row.submitted ? <small>{protoDateTime(row.submitted.submittedAt)}{row.submitted.afterDeadline ? `, ${t.mz.afterDeadline}` : ""}</small> : null}</div>
      ) : null}
      {over}
    </div>
  );
}

export function DraftSheet({ draft, href }: { draft: Skica; href: string }) {
  const short = draft.blocks.reduce((sum, block) => sum + block.text.length, 0) < 420;
  return (
    <div className={paper(short ? styles["from-top"] : styles.fade)} data-sheet="text">
      <Lines blocks={excerpt(draft.blocks, "end")} caret />
      <a className={styles.over} href={href} tabIndex={-1} aria-hidden="true" />
    </div>
  );
}
