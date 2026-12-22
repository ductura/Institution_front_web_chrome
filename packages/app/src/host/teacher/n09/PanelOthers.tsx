"use client";

// REP-3: the tabs "Riječi", "Sesije" and "Oznake" of the right panel.
import { useState } from "react";

import { kindCounts, kindDone, type LookKind } from "./kinds";
import { kindMessages as km, n09Messages as m } from "./messages.hr";
import { sessionDate, sessionMinutes, type SessionSpan } from "./model";
import { PanelIcon } from "./panel-icons";
import { wordHere, type WordKind, type WordRows } from "./panel-model";
import { panelMessages as pm } from "./panel.messages.hr";
import panel from "./Panel.module.css";
import type { Bookmarks } from "./bookmarks";

const WORD_STEP = 400;
const KIND_WORD: Record<WordKind, string> = { text: pm.wordKindText, studio: pm.kindStudio, paste: pm.wordKindPaste, delete: pm.wordKindDelete };

/** Words of the work by session and paragraph; pasted ones are underlined, removed ones struck through, a click goes to the change. */
export function PanelWords({ sessions, n, onJump }: { sessions: readonly WordRows[]; n: number | null; onJump: (index: number) => void }) {
  const [limit, setLimit] = useState(WORD_STEP);
  const total = sessions.reduce((sum, s) => sum + s.total, 0);
  if (total === 0) return <p className={panel.lead}>{pm.wordsEmpty}</p>;
  let budget = limit;
  return (
    <div className={panel.listBox} role="region" aria-label={pm.tabWords} tabIndex={0}>
      <p className={panel.lead}>{pm.wordsLead}</p>
      {sessions.map((s) => {
        if (budget <= 0) return null;
        return (
          <div key={s.session ?? 0}>
            {s.session !== null && <h3 className={panel.wline}>{pm.session(s.session)}</h3>}
            {s.rows.map((row, r) => {
              if (budget <= 0) return null;
              const shown = row.slice(0, budget);
              budget -= shown.length;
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
      {total > limit && <button type="button" className={panel.small} onClick={() => setLimit((l) => l + WORD_STEP)}>{pm.moreWords}</button>}
    </div>
  );
}

/** One row for each session: its name jumps to its start, the button beside it plays that session alone. */
export function PanelSessions({ spans, here, onlySession, playing, onJump, onPlay, kinds, words = [], submitted = null, total }: {
  spans: readonly SessionSpan[]; here: number | null; onlySession: number | null; playing: boolean;
  onJump: (number: number) => void; onPlay: (number: number) => void;
  /** What the summary of a session is counted from: the kinds of its changes and the words the "Riječi" tab lists. */
  kinds?: ReadonlyMap<number, LookKind> | undefined; words?: readonly WordRows[]; submitted?: number | null | undefined; total?: number;
}) {
  if (spans.length === 0) return <p className={panel.lead}>{pm.sessionsEmpty}</p>;
  return (
    <div className={panel.listBox} role="region" aria-label={pm.tabSessions} tabIndex={0}>
      {spans.map((s) => {
        const running = onlySession === s.number && playing;
        return (
          <div key={s.number} className={`${panel.row} ${here === s.number ? panel.chosen : ""}`}>
            <button type="button" className={panel.rowLink} aria-current={here === s.number ? "step" : undefined} onClick={() => onJump(s.number)}>
              <strong>{pm.sessionJump(s.number, sessionDate(s.startedAt))}</strong>
              <span>{`Promjene ${s.first} do ${s.last}, ${m.sessionLength(sessionMinutes(s))}`}</span>
              {kinds !== undefined && <Summary span={s} kinds={kinds} words={words.find((w) => w.session === s.number)}
                submitted={submitted !== null && s.last === total ? submitted : null} />}
            </button>
            <button type="button" className={panel.round} aria-pressed={running} aria-label={running ? m.laneStop(s.number) : m.lanePlay(s.number)} title={m.lanePlay(s.number)} onClick={() => onPlay(s.number)}>
              <PanelIcon name={running ? "pause" : "play"} />
            </button>
          </div>
        );
      })}
      <p className={panel.lead}>{pm.sessionsLead}</p>
    </div>
  );
}

/** What a session did, counted from the record alone: the words that came and went, and its changes by kind. */
function Summary({ span, kinds, words, submitted }: { span: SessionSpan; kinds: ReadonlyMap<number, LookKind>; words: WordRows | undefined; submitted: number | null }) {
  const all = words?.rows.flat() ?? [];
  const removed = all.filter((w) => w.kind === "delete").length;
  const counts = kindCounts(kinds, span);
  const facts = [km.countChanges(span.last - span.first + 1), km.wordsAdded(all.length - removed), ...(removed > 0 ? [km.wordsRemoved(removed)] : []),
    ...(submitted === null ? [] : [km.submitted(submitted).toLowerCase()])];
  return (
    <>
      <span>{facts.join(", ")}</span>
      <span className={panel.mix} aria-hidden="true">{counts.map(({ kind, count }) => <i key={kind} data-tone={kind} style={{ flexGrow: count }} />)}</span>
      <span className={panel.mixWords}>{counts.map(({ kind, count }, i) => <span key={kind} data-tone={kind}>{`${kindDone(kind)} ${count}${i < counts.length - 1 ? "," : ""}`}{" "}</span>)}</span>
    </>
  );
}

/** The bookmarks, in change order; they live in memory for this page only. */
export function PanelBookmarks({ bookmarks, n, describe, onJump }: {
  bookmarks: Bookmarks; n: number | null; describe: (index: number) => { where: string; words: string }; onJump: (index: number) => void;
}) {
  if (bookmarks.items.length === 0) {
    return (
      <div className={panel.empty}>
        <PanelIcon name="bookmark" />
        <h3>{pm.bookmarksEmptyTitle}</h3>
        <p className={panel.lead}>{pm.bookmarksEmpty}</p>
        <button type="button" className={panel.small} disabled={n === null} onClick={() => { if (n !== null) bookmarks.add(n); }}><PanelIcon name="bookmark" />{pm.addBookmark}</button>
      </div>
    );
  }
  return (
    <div className={panel.listBox} role="region" aria-label={pm.tabBookmarks} tabIndex={0}>
      {bookmarks.items.map((b) => {
        const d = describe(b);
        return (
          <div key={b} className={`${panel.row} ${n === b ? panel.chosen : ""}`}>
            <button type="button" className={panel.rowLink} onClick={() => onJump(b)}>
              <strong>{pm.bookmarkRow(b, d.where)}</strong>
              {d.words !== "" && <span>{d.words}</span>}
            </button>
            <button type="button" className={panel.round} title={pm.removeBookmark} aria-label={pm.removeBookmarkN(b)} onClick={() => bookmarks.remove(b)}><PanelIcon name="close" /></button>
          </div>
        );
      })}
      <p className={panel.lead}>{pm.bookmarksLead}</p>
    </div>
  );
}
