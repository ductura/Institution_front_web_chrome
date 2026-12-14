"use client";

// The right panel of the replay, "Tijek pisanja" (REP-3): the card of the mark the replay stands on and the record's gaps above,
// then four tabs as in the replay prototype: Promjene, Riječi, Sesije, Oznake.
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode, type Ref } from "react";

import type { ReplayGap, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import replayStyles from "@/components/replay/ReplayView.module.css";
import { gapWords } from "@/components/replay/replay-view";
import { messagesHr } from "@/lib/i18n/messages.hr";

import type { Bookmarks } from "./bookmarks";
import { n09Messages as m } from "./messages.hr";
import type { SessionSpan } from "./model";
import { PanelIcon } from "./panel-icons";
import { changeTexts, changeWords, groupChanges, wordsOf, type ChangeGroup } from "./panel-model";
import { panelMessages as pm } from "./panel.messages.hr";
import { PanelChanges } from "./PanelChanges";
import { PanelBookmarks, PanelSessions, PanelWords } from "./PanelOthers";
import type { MarkFacts } from "./summary";
import type { Histories } from "./video";
import { sessionPieces } from "./video";
import styles from "./Replay.module.css";
import panel from "./Panel.module.css";

const t = messagesHr.replay;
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
};

export function Panel(p: PanelProps) {
  const { facts, here, canContinue, onContinue, goRef, children, current, bookmarks } = p;
  const [tab, setTab] = useState<PanelTab>("changes");
  const tabRefs = useRef<Partial<Record<PanelTab, HTMLButtonElement | null>>>({});

  const texts = useMemo(() => changeTexts(p.histories), [p.histories]);
  const groups = useMemo(() => groupChanges(p.changes, texts, p.spans), [p.changes, texts, p.spans]);
  const words = useMemo(() => {
    const ranges = p.spans.length > 0 ? p.spans.map((s) => ({ session: s.number as number | null, first: s.first, last: s.last })) : [{ session: null, first: 1, last: p.changes.length }];
    return ranges.map((r) => wordsOf(r.session, sessionPieces(p.histories, p.gaps, r.first, r.last)));
  }, [p.spans, p.histories, p.gaps, p.changes.length]);
  const wordCount = words.reduce((sum, s) => sum + s.total, 0);
  const counts: Record<PanelTab, number> = { changes: p.changes.length, words: wordCount, sessions: p.spans.length, bookmarks: bookmarks.items.length };

  const marked = current !== null && bookmarks.has(current);
  const resolved = current !== null && p.changes.some((change) => change.index === current && change.resolution !== undefined);
  const describe = (index: number) => {
    const c = p.changes.find((x) => x.index === index);
    const id = c?.blockIds[0];
    return { where: pm.paragraph(id === undefined ? null : p.ordinalAt(index, id)), words: changeWords(texts.get(index)) };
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
    <aside className={panel.panel} aria-label={m.sideLabel}>
      <div className={panel.head}>
        <h2 className={panel.title}>{m.panelTitle}</h2>
        <button type="button" className={panel.icon} disabled={current === null} aria-pressed={marked}
          title={marked ? pm.removeBookmark : pm.addBookmarkTitle} aria-label={marked ? pm.removeBookmark : pm.addBookmark}
          onClick={() => { if (current !== null) bookmarks.toggle(current); }}>
          <PanelIcon name={marked ? "saved" : "bookmark"} />
        </button>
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
      {resolved && <div className={replayStyles.gap} role="note" data-replay-resolution="">
        <strong>{t.resolutionTitle}</strong><span>{t.resolutionText}</span><span>{t.resolutionNote}</span>
      </div>}
      <div className={panel.tabs} role="tablist" aria-label={pm.tabsLabel} onKeyDown={move}>
        {TABS.map((id) => (
          <button key={id} ref={(el) => { tabRefs.current[id] = el; }} type="button" role="tab" id={`rp-tab-${id}`} aria-selected={tab === id} aria-controls="rp-tabpanel"
            tabIndex={tab === id ? 0 : -1} className={panel.tab} onClick={() => setTab(id)}>
            {TAB_LABEL[id]}<span className={panel.count}>{counts[id]}</span>
          </button>
        ))}
      </div>
      <div id="rp-tabpanel" role="tabpanel" aria-labelledby={`rp-tab-${tab}`} className={panel.tabpanel}>
        {tab === "changes" && (
          <PanelChanges groups={groups} texts={texts} current={current} ordinalAt={p.ordinalAt} peek={p.peek} onPeek={p.onPeek} onJump={p.onJump} onRepeat={p.onRepeat} />
        )}
        {tab === "words" && <PanelWords sessions={words} n={current} onJump={p.onJump} />}
        {tab === "sessions" && <PanelSessions spans={p.spans} here={p.session} onlySession={p.onlySession} playing={p.playing} onJump={p.onJumpSession} onPlay={p.onPlaySession} />}
        {tab === "bookmarks" && <PanelBookmarks bookmarks={bookmarks} n={current} describe={describe} onJump={p.onJump} />}
      </div>
      {children}
    </aside>
  );
}
