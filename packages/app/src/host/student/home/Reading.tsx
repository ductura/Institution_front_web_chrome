"use client";

import { CloseButton } from "@ductura/ui";
import { useRef, useState } from "react";
import { Dialog } from "@ductura/ui";
import type { CommentThread } from "../../../../../../src/client/comments.ts";
import { appHref } from "../../../../../../src/components/index.ts";
import type { Base } from "../../../bases";
import type { Paper, PaperReader } from "../read/paper";
import type { TaskRow } from "./model";
import { PaperBody } from "./PaperBody";
import s from "./TaskViews.module.css";
import reading from "./Reading.module.css";

function Comments({ threads, href, onClose }: { threads: CommentThread[]; href: string; onClose: () => void }) {
  const entries = threads.flatMap(thread => thread.comments.flatMap((note, index) =>
    note.body ? [{ thread, note, first: index === 0 }] : []
  )).sort((a, b) => Date.parse(b.note.createdWindow) - Date.parse(a.note.createdWindow));
  return <>
    {!entries.length && <p>Za ovaj rad trenutačno nema dostupnih komentara.</p>}
    {entries.map(({ thread, note, first }) => {
      const quote = thread.anchor?.quote || thread.place?.quote;
      const meta = [
        note.role === "teacher" ? "Nastavnik" : "Student",
        first && (thread.mandatory || thread.kind === "must") && "Obvezna dorada",
        thread.state === "resolved" && "Riješeno",
        new Date(note.createdWindow).toLocaleDateString("hr-HR", { timeZone: "Europe/Zagreb" }),
      ];
      return <article key={note.id}>
        <small>{meta.filter(Boolean).join(", ")}</small>
        {first && quote && <blockquote>{quote}</blockquote>}
        <p>{note.body}</p>
        {first && thread.suggestion?.text && <p className={reading.suggest}>Prijedlog, {thread.suggestion.text}</p>}
      </article>;
    })}
    <a href={href} onClick={onClose}>Povijest povratnih informacija →</a>
  </>;
}

export function Reading({ base, row, reader, comments = false }: {
  base: Base; row: TaskRow; reader: PaperReader; comments?: boolean;
}) {
  const [mode, setMode] = useState<"paper" | "comments" | null>(null);
  const [paper, setPaper] = useState<Paper | null>();
  const [notes, setNotes] = useState<CommentThread[] | null>();
  const request = useRef(0);
  const exit = useRef<HTMLButtonElement>(null);
  const close = () => { request.current++; setMode(null); };
  const show = async (target: "paper" | "comments") => {
    const id = ++request.current;
    setMode(target);
    setNotes(undefined);
    setPaper(undefined);
    if (target === "comments") {
      const rows = await reader.comments?.(row.id).catch(() => null) ?? null;
      if (id === request.current) setNotes(rows);
    } else {
      const work = await reader.text(row.id, "all").catch(() => null);
      if (id === request.current) setPaper(work);
    }
  };
  const unavailable = <>
    <p role="alert">Sadržaj trenutačno nije dostupan.</p>
    <button type="button" onClick={() => { exit.current?.focus(); if (mode) void show(mode); }}>Pokušaj ponovno</button>
  </>;
  const documentView = mode === "paper";
  const label = documentView ? "Pregled rada" : "Komentari";
  return <>
    <button className={s.read} aria-haspopup="dialog" type="button" onClick={() => void show(comments ? "comments" : "paper")}>
      {comments ? row.feedback === "read" ? "Povratne informacije" : "Novi komentari" : "Pregled rada"}
    </button>
    {mode && <Dialog open closeOnBackdrop bare initialFocus={exit} title={label + ", " + row.title} onClose={close}>
      <div className={reading.reader} data-reading={mode}>
        <header>
          <strong>{label}</strong>
          {(!documentView || reader.comments || row.feedback === "new" || row.feedback === "read" || comments) &&
            <button type="button" onClick={() => { exit.current?.focus(); void show(documentView ? "comments" : "paper"); }}>
              {documentView ? "Komentari" : "Pregled rada"}
            </button>}
          <CloseButton type="button" ref={exit} aria-label="Zatvori" onClick={close} />
        </header>
        <div key={mode} className={reading.scroll} role="region" aria-label={label} tabIndex={0}>
          {!documentView ? <>
            <small>{row.course}</small>
            <h3>{row.title}</h3>
            {notes === undefined ? <p role="status">Učitavanje…</p> : notes === null ? unavailable
              : <Comments threads={notes} onClose={close} href={appHref(base, `/student/radni-prostor/${encodeURIComponent(row.id)}/povratno`)} />}
          </> : paper === undefined ? <p role="status">Učitavanje…</p> : paper === null ? unavailable
            : !paper.document && !paper.blocks.length ? <p role="status">Za ovaj rad još nema dostupnog teksta.</p>
            : <article className={reading.page} lang={paper.language}>
              {row.practice && <small className={reading.notice}>Ogledni rad, samo za čitanje</small>}
              <small>{row.course || "Rad"}</small>
              <h1>{row.title}</h1>
              {paper.document ? <PaperBody source={paper.document} /> : paper.blocks.map((block, i) => block.kind === "h" ? <h2 key={i}>{block.text}</h2> : <p key={i}>{block.text}</p>)}
            </article>}
        </div>
      </div>
    </Dialog>}
  </>;
}
