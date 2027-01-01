"use client";

// The right panel of the replay, "Tijek pisanja" (REP-3): the card of the mark the replay stands on and the record's gaps above,
// then four tabs as in the replay prototype: Promjene, Riječi, Sesije, Oznake.
import type { CellChange } from "./CellChange";
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";

import type { ReplayGap, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import replayStyles from "@/components/replay/ReplayView.module.css";
import { fill, gapWords } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";

import type { Bookmarks } from "./bookmarks";
import type { Submissions } from "./submissions";
import { kindCounts, kindFilter, type LookKind } from "./kinds";
import type { ChartEvent } from "./chart-event";
import type { FormulaChange } from "./FormulaChange";
import { KindIcon } from "./KindIcon";
import { kindMessages as km, n09Messages as m, trackMessages as tm } from "./messages.hr";
import type { SessionSpan } from "./model";
import { changeTexts, groupChanges, wordHere, type ChangeGroup, type WordRows } from "./panel-model";
import { panelMessages as pm } from "./panel.messages.hr";
import { PanelChanges, type ChangesProps } from "./PanelChanges";
import { reportedNote } from "./reported-note";
import { markRows, PanelBookmarks, PanelSessions, PanelWords } from "./PanelOthers";
import type { MarkFacts } from "./summary";
import type { Histories } from "./video";
import { sessionWords } from "./session-words";
import { changedParagraphs } from "./whole-word";
import styles from "./Replay.module.css";
import panel from "./Panel.module.css";

const t = messagesHr.replay;
const MARKED: ReadonlySet<LookKind> = new Set(["paste", "suggestion", "studio", "restore"]);
type Gap = { gap: Parameters<typeof gapWords>[0]; beforeIndex: number };
export type PanelTab = "changes" | "words" | "sessions" | "bookmarks";
const TABS: readonly PanelTab[] = ["changes", "words", "sessions", "bookmarks"];
const TAB_LABEL: Record<PanelTab, string> = { changes: pm.tabChanges, words: pm.tabWords, sessions: pm.tabSessions, bookmarks: pm.tabBookmarks };

export type PanelProps = {
  facts: MarkFacts | null; here: readonly Gap[];
  /** "Nastavi" only plays on; on the last step there is nothing to play, so it is not shown. */
  canContinue: boolean; onContinue: () => void; goRef: Ref<HTMLButtonElement>;
  children?: ReactNode;
  /** The change the replay stands on, or null before the first one (and while a session waits at its start). */
  current: number | null;
  cell?: CellChange | null | undefined;
  formulas?: FormulaChange | null | undefined;
  chart?: ChartEvent | null | undefined;
  inserted?: ChangesProps["inserted"];
  changes: readonly ReplayPlayerChange[];
  histories: Histories;
  gaps: readonly { gap: ReplayGap; beforeIndex: number }[];
  spans: readonly SessionSpan[];
  /** The session the replay is in, the one that plays alone (if any) and whether the replay plays. */
  session: number | null; onlySession: number | null; playing: boolean;
  /** The paragraph's number as the sheet shows it after change `index`; keep the function's identity while the record is the same. */
  ordinalAt: (index: number, blockId: string) => number | null;
  /** The sheet as it was before the shown change (true) or as it is after it. */
  peek: boolean; onPeek: (on: boolean) => void;
  onJump: (index: number) => void;
  onRepeat: (group: ChangeGroup) => void;
  onJumpSession: (number: number) => void;
  onPlaySession: (number: number) => void;
  bookmarks: Bookmarks;
  /** The list's rows and texts when the page has them already; else the panel derives them. */
  texts?: ReturnType<typeof changeTexts>; groups?: readonly ChangeGroup[];
  kinds?: ReadonlyMap<number, LookKind>;
  /** The kinds the list is narrowed to; none means all of them. */
  filter?: ReadonlySet<LookKind>; onFilter?: (kind: LookKind) => void;
  chapterOf?: (blockId: string) => string | null;
  /** The number of the submitted version by the change it ends with. */
  sent?: Submissions;
  onCopyLink?: (from: HTMLButtonElement) => void;
  /** The button that closes the panel where it is a drawer. */
  close?: ReactNode;
};

export function Panel(p: PanelProps) {
  const { facts, here, canContinue, onContinue, goRef, children, current, bookmarks } = p;
  const [tab, setTab] = useState<PanelTab>("changes");
  const tabRefs = useRef<Partial<Record<PanelTab, HTMLButtonElement | null>>>({});

  const texts = useMemo(() => p.texts ?? changeTexts(p.histories), [p.texts, p.histories]);
  const groups = useMemo(() => p.groups ?? groupChanges(p.changes, texts, p.spans), [p.groups, p.changes, texts, p.spans]);
  const paragraphs = useMemo(() => changedParagraphs(p.histories), [p.histories]);
  const kindTotals = useMemo(() => (p.kinds === undefined ? [] : kindCounts(p.kinds)), [p.kinds]);
  // The marks of the record itself: what came in from outside the reader's own keys, one for each group of changes.
  const marks = useMemo(() => groups.map((g) => g.first).filter((index) => MARKED.has(p.kinds?.get(index) ?? "type")), [groups, p.kinds]);
  // Whole words, from the text of the paragraphs around each change; a word that only grew on is listed again but counted once.
  const words = useMemo(() => {
    const ranges = p.spans.length > 0 ? p.spans.map((s) => ({ session: s.number as number | null, first: s.first, last: s.last })) : [{ session: null, first: 1, last: p.changes.length }];
    return ranges.map((r) => sessionWords(r.session, r.first, r.last, p.changes, paragraphs));
  }, [p.spans, p.changes, paragraphs]);
  // As in the prototype, the tab lists the words of the change the reader is at, and counts those.
  const hereWords = useMemo((): WordRows[] => {
    if (current === null) return [];
    const kept = words.map((s) => {
      const rows = s.rows.map((row) => row.filter((w) => wordHere(w, current))).filter((row) => row.length > 0);
      const total = rows.reduce((sum, row) => sum + row.length, 0);
      return { session: s.session, rows, total, count: total };
    });
    return kept.filter((s) => s.total > 0);
  }, [words, current]);
  const wordCount = hereWords.reduce((sum, s) => sum + s.count, 0);
  const counts: Record<PanelTab, number> = { changes: p.changes.length, words: wordCount, sessions: p.spans.length, bookmarks: markRows(bookmarks.items, marks, p.sent).length };
  // The labels stay whole: with long numbers the row of tabs is set a little smaller.
  const digits = Object.values(counts).join("").length;

  const marked = current !== null && bookmarks.has(current);
  const resolved = current !== null && p.changes.some((change) => change.index === current && change.resolution !== undefined);
  const notReceived = current === null ? undefined : p.changes.find((change) => change.index === current && change.stepsNotReceived === true);
  const where = (index: number) => {
    const id = p.changes[index - 1]?.blockIds[0];
    return pm.place(id === undefined ? null : p.chapterOf?.(id) ?? null, id === undefined ? null : p.ordinalAt(index, id));
  };

  const move = (e: KeyboardEvent<HTMLDivElement>) => {
    const at = TABS.indexOf(tab);
    const to = e.key === "ArrowRight" ? (at + 1) % TABS.length : e.key === "ArrowLeft" ? (at + TABS.length - 1) % TABS.length : e.key === "Home" ? 0 : e.key === "End" ? TABS.length - 1 : -1;
    if (to < 0) return;
    e.preventDefault();
    // The keys are the tablist's own: they must not reach the replay's key map behind it.
    e.stopPropagation();
    const next = TABS[to]!;
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <aside className={panel.panel} aria-label={m.panelTitle}>
      <div className={panel.head}>
        <h2 className={panel.title}>{m.panelTitle}</h2>
        {p.onCopyLink && <button type="button" className={panel.icon} disabled={current === null} title={tm.copyLink} aria-label={tm.copyLink}
          onClick={(e) => p.onCopyLink?.(e.currentTarget)}><KindIcon name="link" /></button>}
        <button type="button" className={panel.icon} disabled={current === null} aria-pressed={marked}
          title={marked ? pm.removeBookmark : pm.addBookmarkTitle} aria-label={marked ? pm.removeBookmark : pm.addBookmark}
          onClick={() => { if (current !== null) bookmarks.toggle(current); }}>
          <KindIcon name="bookmark" />
        </button>
        {p.close}
      </div>
      {facts !== null && (
        <section className={`${styles.event} ${facts.kind === "delete" ? styles.eventDelete : ""}`} aria-labelledby="rp-event">
          <h3 id="rp-event" className={styles.eventKind}>{facts.kind === "delete" ? m.eventDelete : facts.kind === "drop" ? m.eventDrop : m.eventPaste}</h3>
          <p className={styles.eventFact}>{m.eventChars(m.chars(facts.chars))}</p>
          {facts.kind !== "delete" && <p className={styles.eventNote}>{`${m.eventCited(facts.cited, facts.paragraphs > 1)} ${m.eventLater(facts.later, facts.paragraphs > 1)}`}</p>}
          {canContinue && <button ref={goRef} type="button" className="btn" onClick={onContinue}>{m.eventGo}</button>}
        </section>
      )}
      {/* A gap of the record is said in the window, where the replay is watched: a gap is shown as a gap (PRODUCT §5). */}
      {here.length > 0 && (
        <div className={styles.barGaps}>
          {here.map((g) => {
            const words = gapWords(g.gap, g.beforeIndex);
            return <div key={`${g.gap}-${g.beforeIndex}`} className={replayStyles.gap} role="note"><strong>{t.gapTitle}</strong><span>{words.text}</span>{words.note !== null && <span>{words.note}</span>}</div>;
          })}
        </div>
      )}
      {/* The text goes on over the same document, so this is no gap of the chain; it is said in the same words and place. */}
      {notReceived && <div className={replayStyles.gap} role="note" data-replay-steps-not-received="">
        <strong>{t.gapTitle}</strong><span>{fill(t.stepsNotReceivedText, { n: notReceived.index })}</span><span>{reportedNote(notReceived.interruption)}</span>
      </div>}
      {resolved && <div className={replayStyles.gap} role="note" data-replay-resolution="">
        <strong>{t.resolutionTitle}</strong><span>{t.resolutionText}</span><span>{t.resolutionNote}</span>
      </div>}
      <div className={panel.tabs} role="tablist" data-tight={digits > 9 ? "" : undefined} aria-label={pm.tabsLabel} onKeyDown={move}>
        {TABS.map((id) => (
          <button key={id} ref={(el) => { tabRefs.current[id] = el; }} type="button" role="tab" id={`rp-tab-${id}`} aria-selected={tab === id} aria-controls="rp-tabpanel"
            tabIndex={tab === id ? 0 : -1} className={panel.tab} onClick={() => setTab(id)}>
            {TAB_LABEL[id]}<span className={panel.count}>{counts[id]}</span>
          </button>
        ))}
      </div>
      <div id="rp-tabpanel" role="tabpanel" aria-labelledby={`rp-tab-${tab}`} className={panel.tabpanel}>
        {tab === "changes" && kindTotals.length > 1 && p.onFilter && (
          <div className={panel.filter} role="group" aria-label={km.filterLabel}>
            {kindTotals.map(({ kind, count }) => (
              <button key={kind} type="button" data-tone={kind} aria-pressed={p.filter?.has(kind) ?? false} aria-label={km.filterButton(kindFilter(kind), count)}
                onClick={() => p.onFilter?.(kind)}>
                <KindIcon name={kind} size={16} /><span>{kindFilter(kind)}</span>{" "}<span className={panel.count}>{count}</span>
              </button>
            ))}
          </div>
        )}
        {tab === "changes" && (
          <PanelChanges cell={p.cell} formulas={p.formulas} chart={p.chart} inserted={p.inserted} groups={groups} paragraphs={paragraphs} current={current} ordinalAt={p.ordinalAt} peek={p.peek} onPeek={p.onPeek} onJump={p.onJump} onRepeat={p.onRepeat}
            kinds={p.kinds} filter={p.filter} spans={p.spans} chapterOf={p.chapterOf} sent={p.sent} />
        )}
        {tab === "words" && <PanelWords sessions={hereWords} n={current} onJump={p.onJump} />}
        {tab === "sessions" && <PanelSessions spans={p.spans} here={p.session} onJump={p.onJumpSession}
          kinds={p.kinds} words={words} sent={p.sent} />}
        {tab === "bookmarks" && <PanelBookmarks bookmarks={bookmarks} marks={marks} kinds={p.kinds} sent={p.sent} n={current} where={where} onJump={p.onJump} />}
      </div>
      {children}
    </aside>
  );
}
