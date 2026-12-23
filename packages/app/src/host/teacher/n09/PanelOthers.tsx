"use client";

// REP-3: the tabs "Riječi", "Sesije" and "Oznake" of the right panel, in the flat rows of REPRODUKCIJA-IZGLED-2.
import { useEffect, useMemo, useRef, useState } from "react";

import { kindCounts, kindDone, kindTitle, type LookKind } from "./kinds";
import { KindIcon } from "./KindIcon";
import { kindMessages as km, n09Messages as m } from "./messages.hr";
import { sessionDate, sessionMinutes, type SessionSpan } from "./model";
import { wordHere, wordPlace, type WordKind, type WordRows } from "./panel-model";
import { panelMessages as pm } from "./panel.messages.hr";
import panel from "./Panel.module.css";
import type { Bookmarks } from "./bookmarks";
import type { Submissions } from "./submissions";

const WORD_STEP = 400;
const MARK_STEP = 200;
const KIND_WORD: Record<WordKind, string> = { text: pm.wordKindText, studio: pm.kindStudio, paste: pm.wordKindPaste, delete: pm.wordKindDelete };

/** Brings the row the replay stands in into view, when the tab opens and when that row changes; a row in view is left alone. */
function useCurrentInView(at: number | null) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (box === null) return;
    const show = () => {
      const word = box.querySelector<HTMLElement>("[aria-current=step]");
      if (word === null || box.clientHeight === 0) return;
      const row = (word.closest("li") ?? word).getBoundingClientRect();
      const view = box.getBoundingClientRect();
      if (row.top < view.top || row.bottom > view.bottom) box.scrollTop += row.top - view.top - view.height * 0.3;
    };
    show();
    if (typeof ResizeObserver === "undefined") return;
    // A phone's drawer has no height until it is opened.
    let had = box.clientHeight;
    const seen = new ResizeObserver(() => { if (had === 0) show(); had = box.clientHeight; });
    seen.observe(box);
    return () => seen.disconnect();
  }, [at]);
  return ref;
}

/**
 * Words of the work by session and paragraph; pasted ones are underlined, removed ones struck through, a click goes to the
 * change. A long work is drawn from near the words the replay stands in, with the earlier ones and the later ones to ask for.
 */
export function PanelWords({ sessions, n, onJump }: { sessions: readonly WordRows[]; n: number | null; onJump: (index: number) => void }) {
  const [limit, setLimit] = useState(WORD_STEP);
  const box = useCurrentInView(n);
  const [back, setBack] = useState(0);
  const total = sessions.reduce((sum, s) => sum + s.total, 0);
  const place = useMemo(() => (total > WORD_STEP && n !== null ? wordPlace(sessions, n) : 0), [sessions, n, total]);
  const from = Math.max(0, (Math.floor(place / WORD_STEP) - back) * WORD_STEP);
  const to = Math.max(from + limit, place + WORD_STEP / 2);
  if (total === 0) return <p className={panel.lead}>{pm.wordsEmpty}</p>;
  let at = 0;
  return (
    <div ref={box} className={panel.listBox} role="region" aria-label={pm.tabWords} tabIndex={0}>
      <p className={panel.lead}>{pm.wordsLead}</p>
      {from > 0 && <button type="button" className={panel.small} onClick={() => setBack((b) => b + 1)}>{pm.earlierWords}</button>}
      {sessions.map((s) => {
        const first = at;
        if (first + s.total <= from || first >= to) { at += s.total; return null; }
        return (
          <div key={s.session ?? 0}>
            {s.session !== null && <h3 className={panel.wline}>{pm.session(s.session)}</h3>}
            {s.rows.map((row, r) => {
              const start = at;
              at += row.length;
              if (at <= from || start >= to) return null;
              const shown = row.slice(Math.max(0, from - start), to - start);
              return (
                <p key={r} className={panel.wordRow}>
                  {shown.map((w, i) => (
                    <button key={i} type="button"
                      className={`${panel.word} ${w.kind === "paste" ? panel.pasted : ""} ${w.kind === "delete" ? panel.removedWord : ""} ${n !== null && wordHere(w, n) ? panel.here : ""}`}
                      aria-current={n !== null && wordHere(w, n) ? "step" : undefined}
                      aria-label={pm.wordLabel(KIND_WORD[w.kind], w.text, w.last)} onClick={() => onJump(w.last)}>{w.text}</button>
                  ))}
                </p>
              );
            })}
          </div>
        );
      })}
      {total > to && <button type="button" className={panel.small} onClick={() => setLimit((l) => l + WORD_STEP)}>{pm.moreWords}</button>}
    </div>
  );
}

/** One row for each session: the row goes to the session's start, the button beside it plays that session alone. */
export function PanelSessions({ spans, here, onlySession, playing, onJump, onPlay, kinds, words = [], sent }: {
  spans: readonly SessionSpan[]; here: number | null; onlySession: number | null; playing: boolean;
  onJump: (number: number) => void; onPlay: (number: number) => void;
  /** What the summary of a session is counted from: the kinds of its changes and the words the "Riječi" tab lists. */
  kinds?: ReadonlyMap<number, LookKind> | undefined; words?: readonly WordRows[];
  /** The number of the submitted version by the change it ends with. */
  sent?: Submissions | undefined;
}) {
  const box = useCurrentInView(here);
  if (spans.length === 0) return <p className={panel.lead}>{pm.sessionsEmpty}</p>;
  return (
    <div ref={box} className={panel.listBox} role="region" aria-label={pm.tabSessions} tabIndex={0}>
      <ul className={panel.entries}>
        {spans.map((s) => {
          const running = onlySession === s.number && playing;
          return (
            <li key={s.number} className={`${panel.row} ${here === s.number ? panel.chosen : ""}`}>
              <button type="button" className={panel.rowLink} aria-current={here === s.number ? "step" : undefined} onClick={() => onJump(s.number)}>
                <span className={panel.ordinal} aria-hidden="true">{s.number}</span><span className="visually-hidden">{pm.session(s.number)}, </span>
                <strong>{sessionDate(s.startedAt)}</strong>{" "}
                <span className={panel.number}>{km.countChanges(s.last - s.first + 1)}</span>{" "}
                <Summary span={s} kinds={kinds} words={words.find((w) => w.session === s.number)}
                  sent={sent} />
              </button>
              <button type="button" className={panel.icon} aria-pressed={running} aria-label={running ? m.laneStop(s.number) : m.lanePlay(s.number)} title={m.lanePlay(s.number)} onClick={() => onPlay(s.number)}>
                <KindIcon name={running ? "pause" : "play"} size={14} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** What a session did, counted from the record alone: its length, the words that came and went, and its changes by kind. */
function Summary({ span, kinds, words, sent }: { span: SessionSpan; kinds: ReadonlyMap<number, LookKind> | undefined; words: WordRows | undefined; sent: Submissions | undefined }) {
  const all = words?.rows.flat() ?? [];
  const removed = all.filter((w) => w.kind === "delete").length;
  const added = (words?.count ?? 0) - removed;
  const counts = kinds === undefined ? [] : kindCounts(kinds, span);
  const facts = [m.sessionLength(sessionMinutes(span)), ...(kinds === undefined ? [] : [km.wordsAdded(added)]), ...(removed > 0 ? [km.wordsRemoved(removed)] : []),
    ...[...(sent ?? [])].flatMap(([index, version]) => (index >= span.first && index <= span.last ? [km.submitted(version).toLowerCase()] : []))];
  return (
    <>
      <small>{facts.join(", ")}</small>{" "}
      {counts.length > 0 && <span className={panel.mix} aria-hidden="true">{counts.map(({ kind, count }) => <i key={kind} data-tone={kind} style={{ flexGrow: count }} />)}</span>}
      {counts.length > 0 && <small>{counts.map(({ kind, count }) => `${kindDone(kind)} ${count}`).join(", ")}</small>}
    </>
  );
}

/**
 * The marks in change order: the ones the record itself has (a paste, an accepted suggestion, a restored version) and the reader's
 * own, which live in memory for this page only and can be taken off here.
 */
export function PanelBookmarks({ bookmarks, marks, kinds, sent, n, where, onJump }: {
  bookmarks: Bookmarks; marks: readonly number[]; kinds?: ReadonlyMap<number, LookKind> | undefined; sent?: Submissions | undefined;
  n: number | null; where: (index: number) => string; onJump: (index: number) => void;
}) {
  const [limit, setLimit] = useState(MARK_STEP);
  const box = useCurrentInView(n);
  const own = bookmarks.items;
  const marked = new Set(marks);
  const rows = markRows(own, marks, sent);
  if (rows.length === 0) return (
    <div className={panel.empty}>
      <h3>{pm.bookmarksEmptyTitle}</h3>
      <p>{pm.bookmarksEmpty}</p>
      <button type="button" className={panel.small} disabled={n === null} onClick={() => { if (n !== null) bookmarks.add(n); }}><KindIcon name="bookmark" />{pm.addBookmark}</button>
    </div>
  );
  return (
    <div ref={box} className={panel.listBox} role="region" aria-label={pm.tabBookmarks} tabIndex={0}>
      <ul className={panel.entries}>
        {rows.slice(0, limit).map((index) => {
          const mine = own.includes(index);
          const kind = kinds?.get(index) ?? "type";
          const version = sent?.get(index);
          return (
            <li key={index} className={`${panel.row} ${n === index ? panel.chosen : ""}`}>
              <button type="button" className={panel.rowLink} aria-current={n === index ? "step" : undefined} onClick={() => onJump(index)}>
                <span className={panel.pin} data-tone={mine || version !== undefined ? undefined : kind}><KindIcon name={mine ? "bookmark" : version !== undefined ? "send" : kind} size={20} /></span>
                <strong>{version !== undefined ? km.submitted(version) : marked.has(index) ? kindTitle(kind) : pm.bookmarkOwn}</strong>{" "}
                <span className={panel.number}>{index}</span>{" "}
                <small>{where(index)}</small>
              </button>
              {mine && <button type="button" className={panel.icon} title={pm.removeBookmark} aria-label={pm.removeBookmarkN(index)} onClick={() => bookmarks.remove(index)}><KindIcon name="close" /></button>}
            </li>
          );
        })}
      </ul>
      {rows.length > limit && <button type="button" className={panel.small} onClick={() => setLimit((l) => l + MARK_STEP)}>{pm.moreMarks}</button>}
      {own.length > 0 && <p className={panel.lead}>{pm.bookmarksLead}</p>}
    </div>
  );
}

/** Every marked change once, in order: the reader's own, the record's and the ones a submitted version ends with. */
export const markRows = (own: readonly number[], marks: readonly number[], sent?: Submissions): number[] =>
  [...new Set([...own, ...marks, ...(sent?.keys() ?? [])])].sort((a, b) => a - b);
