"use client";

import { PageFrame, PageState, SegmentedControl } from "@ductura/ui";
// The editor's serif, so the sheet's text is the editor's (Daniel 10. 12.).
import "@ductura/ui/editor-fonts.css";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";

import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import type { SessionMark } from "@/client/session-marks";
import { blockRuns } from "@/components/shell/manuscript-blocks";
import SheetFrame from "@/components/shell/SheetFrame";
import { useReplay } from "@/components/replay/ReplayView";
import replayStyles from "@/components/replay/ReplayView.module.css";
import {
  deletedOption, deletedParagraphs, describeChange, fill, gapWords, historyRows, nodeText, paragraphEdits, paragraphOption, replayBlocks,
  replaySources, stepsOf, type ChangePart, type ParagraphEdit,
} from "@/components/replay/replay-view";
import type { DocumentNode, DocumentNodeV3 } from "@/domain/document";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { n09Messages as m } from "./messages.hr";
import type { ReplaySession } from "@/client/replay";

import {
  DEFAULT_SPEED, followingStep, keyAction, parseSpeed, playable, precedingStep, sessionAt, sessionDate, sessionMinutes, sessionSpans, sourceTag, stepDelay, stepsIn, SPEEDS,
  type Speed,
} from "./model";
import { advance, historiesOf, markPercent, markSize, marksOf, pasted, playFrom } from "./video";
import { originsAt, type Origin } from "./sheet";
import { SheetBlock } from "./SheetBlock";
import { markFacts } from "./summary";
import styles from "./Replay.module.css";
import { workPageStyles as page } from "../n07/WorkPage";
import stack from "../work/card-stack.module.css";
import { useTaskCrumb } from "../n06/task-context";

const t = messagesHr.replay;
type Player = Extract<ReplayPlayer, { ok: true }>;

function Text({ nodes, touched, edits, origins, pasteNow, sources }: {
  nodes: readonly DocumentNodeV3[]; touched: ReadonlySet<string>; edits: ReadonlyMap<string, ParagraphEdit>;
  origins: ReadonlyMap<string, readonly Origin[] | null>; pasteNow: boolean; sources: readonly unknown[];
}) {
  // As in the replay prototype, no paragraph steps back; the touched one is marked for assistive technology only.
  const block = (node: DocumentNodeV3) => (
    <SheetBlock key={node.id} node={node} sources={sources} edit={edits.get(node.id) ?? null} origins={origins.get(node.id) ?? null} pasteNow={pasteNow}
      focus={touched.has(node.id) ? "on" : "off"} />
  );
  return (
    <SheetFrame>
      <div className={`manuscript ${replayStyles.text} ${styles.sheet}`} role="document" aria-label={t.sheetLabel}>
        {/* blockRuns reads only the block types, which v3 shares with v1. */}
        {blockRuns([...nodes] as DocumentNode[]).map((run) => run.kind === "list" ? <ul key={run.items[0]!.id}>{run.items.map(block)}</ul>
          : run.kind === "quote" ? <blockquote key={run.items[0]!.id}>{run.items.map(block)}</blockquote> : block(run.node))}
      </div>
    </SheetFrame>
  );
}

const ordinalIn = (nodes: readonly DocumentNodeV3[] | null, id: string): number | null => {
  const i = nodes?.findIndex((node) => node.id === id) ?? -1;
  return i < 0 ? null : i + 1;
};

/** The player over one verified record; `n` is the change shown (from 1; 0 only for a record with gaps and no change). */
export function N09Player({ player, sessions = [], intro }: { player: Player; sessions?: readonly ReplaySession[]; intro?: string }) {
  const [n, setN] = useState(player.total);
  const [scoped, setScoped] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>(DEFAULT_SPEED);
  const [pauseAtMarks, setPauseAtMarks] = useState(true);
  // REPRO-SESIJE-WEB: the number of the one session that is played alone, or null for the whole work.
  const [only, setOnly] = useState<number | null>(null);

  const finalNodes = useMemo(() => replayBlocks(player.documentAt(player.total)) ?? [], [player]);
  const nodes = useMemo(() => replayBlocks(player.documentAt(n)), [player, n]);
  const priorNodes = useMemo(() => (n > 0 ? replayBlocks(player.documentAt(n - 1)) : null), [player, n]);
  const change = useMemo(() => player.entries.flatMap((e) => (e.entry === "change" && e.change.index === n ? [e.change] : []))[0] ?? null, [player, n]);
  const gaps = useMemo(() => player.entries.flatMap((e) => (e.entry === "gap" ? [e] : [])), [player]);
  const deleted = useMemo(() => deletedParagraphs(
    player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : [])), new Set(finalNodes.map((node) => node.id)),
  ), [player, finalNodes]);
  const spans = useMemo(() => sessionSpans(sessions, player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : []))), [sessions, player]);
  const onlySpan = useMemo(() => spans.find((s) => s.number === only) ?? null, [spans, only]);
  const steps = useMemo(
    () => stepsIn(playable(stepsOf(player.total, scoped === null ? null : player.paragraphHistory(scoped))), onlySpan),
    [player, scoped, onlySpan],
  );
  const hereSession = sessionAt(spans, n);
  const place = Math.max(0, steps.reduce((p, s, i) => (s <= n ? i : p), 0));

  // ED-REPRODUKCIJA-VIDEO: the paragraph histories are read once; the marks are the pastes and the larger deletions.
  const histories = useMemo(() => historiesOf(player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : [])), player.paragraphHistory), [player]);
  const marks = useMemo(() => marksOf(histories), [histories]);
  const markAt = useMemo(() => new Set(marks.map((mark) => mark.index)), [marks]);
  const origins = useMemo(
    () => new Map((nodes ?? []).map((node) => [node.id, originsAt(histories.get(node.id) ?? [], n, nodeText(node))] as const)),
    [nodes, histories, n],
  );

  const next = followingStep(steps, n);
  useEffect(() => {
    if (!playing) return;
    if (next === null) { setPlaying(false); return; }
    // One key a tick: the fastest speed is 15 ms a key, about one frame of the browser. A tick moves on from the step at or
    // before the change shown (playFrom), so the first step is not skipped, and advance never moves past a mark.
    const delay = stepDelay(speed);
    const tick = Math.max(16, delay);
    const timer = setTimeout(() => {
      const to = steps[advance(steps, playFrom(steps, n), Math.round(tick / delay), pauseAtMarks ? markAt : null)]!;
      setN(to);
      if (pauseAtMarks && markAt.has(to)) { setPlaying(false); setStoppedAt(to); }
    }, tick);
    return () => clearTimeout(timer);
  }, [playing, next, speed, steps, n, pauseAtMarks, markAt]);
  // ED-REPRODUKCIJA-VIDEO C: when playback stops on a mark by itself, "Nastavi" on the mark's card takes the focus.
  const [stoppedAt, setStoppedAt] = useState<number | null>(null);
  const goRef = useRef<HTMLButtonElement>(null);
  // The card goes with the mark once playback moves on, so "Nastavi" hands the focus to the play button and the keys keep working.
  const playRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (stoppedAt !== null && stoppedAt === n) goRef.current?.focus();
  }, [stoppedAt, n]);

  const shownId = scoped ?? change?.blockIds[0] ?? null;
  const shownHistory = useMemo(() => (shownId === null ? null : player.paragraphHistory(shownId)), [player, shownId]);
  const touchedHistories = useMemo(() => (change?.blockIds ?? []).map((id) => ({ id, history: player.paragraphHistory(id) })), [player, change]);

  if (nodes === null) return <p className={replayStyles.state} role="alert">{t.unavailable}</p>;

  const ordinal = (id: string) => ordinalIn(nodes, id) ?? ordinalIn(priorNodes, id);
  const parts: ChangePart[] = touchedHistories.flatMap(({ id, history }) => {
    const entry = history.find((e) => e.entry === "change" && e.index === n);
    return entry?.entry === "change" ? [{ ordinal: ordinal(id), removed: entry.removed, inserted: entry.inserted }] : [];
  });
  const shownNode = nodes.find((node) => node.id === shownId);
  const rows = shownHistory === null ? [] : historyRows(shownHistory, n, shownNode === undefined ? null : nodeText(shownNode));
  const shownOrdinal = shownId === null ? null : ordinal(shownId);
  const here = gaps.filter((g) => g.beforeIndex === n || (g.beforeIndex === n + 1 && (g.gap === "not_resumed" || n === 0)));
  const tag = change === null ? null : sourceTag(change.source);

  const listed = (id: string | undefined) => (id !== undefined && (finalNodes.some((node) => node.id === id) || deleted.includes(id)) ? id : undefined);
  const choose = (id: string | null) => {
    setScoped(id);
    if (id === null) return;
    const own = playable(stepsOf(player.total, player.paragraphHistory(id)));
    if (own.length > 0) setN(own.reduce((p, s) => (s <= n ? s : p), own[0]!));
  };
  const seek = (to: number | null) => { setPlaying(false); setStoppedAt(null); if (to !== null) setN(to); };
  // The jump to the start of a session leaves the work whole: it moves, it does not narrow.
  const jumpTo = (number: number) => {
    const span = spans.find((s) => s.number === number);
    if (span === undefined) return;
    setScoped(null);
    setOnly(null);
    seek(span.first);
  };
  const playOnly = (number: number | null) => {
    setOnly(number);
    const span = spans.find((s) => s.number === number);
    if (span === undefined) return;
    setPlaying(false);
    setN(span.first);
  };
  const toggle = () => {
    setStoppedAt(null);
    if (playing) { setPlaying(false); return; }
    if (next === null && steps[0] !== undefined) setN(steps[0]);
    setPlaying(true);
  };
  const prev = precedingStep(steps, n);
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const act = keyAction(e.key, e.target as Element, { ctrl: e.ctrlKey, alt: e.altKey, meta: e.metaKey, shift: e.shiftKey });
    if (act === null) return;
    e.preventDefault();
    if (act === "toggle") toggle();
    else if (act === "previous") seek(prev);
    else if (act === "next") seek(next);
    else if (act === "first") seek(steps[0] ?? null);
    else seek(steps[steps.length - 1] ?? null);
  };
  const spoken = change === null ? t.startLive : describeChange(n, change.kind, parts);

  const percent = steps.length <= 1 ? 0 : Math.round((place / (steps.length - 1)) * 100);
  const shownMark = marks.find((mark) => mark.index === n) ?? null;
  const facts = shownMark === null ? null : markFacts(shownMark, histories, finalNodes);

  return (
    <div className={`${replayStyles.player} ${styles.video}`} onKeyDown={onKeyDown}>
      {intro !== undefined && <p className={replayStyles.meta}>{intro}</p>}
      {/* ED-REPRODUKCIJA-VIDEO C: the layout of the replay prototype, the sheet with the facts beside it and the bar under it. */}
      <div className={styles.stage}>
        <div className={styles.sheetCol}>
          <Text nodes={nodes} touched={new Set(n > 0 ? change?.blockIds ?? [] : [])} sources={replaySources(player.documentAt(n))} origins={origins}
            pasteNow={n > 0 && change !== null && pasted(change.source)}
            edits={n > 0 ? paragraphEdits(touchedHistories, n, nodes) : new Map<string, ParagraphEdit>()} />
        </div>
        <aside className={styles.side} aria-label={m.sideLabel}>
          {facts !== null && (
            <section className={`${styles.sideCard} ${styles.event} ${facts.kind === "delete" ? styles.eventDelete : ""}`} aria-labelledby="rp-event">
              <h2 id="rp-event" className={styles.eventKind}>
                <i aria-hidden="true" className={facts.kind === "delete" ? styles.keyDelete : styles.keyPaste} />
                {facts.kind === "delete" ? m.eventDelete : facts.kind === "drop" ? m.eventDrop : m.eventPaste}
              </h2>
              <p className={styles.eventFact}>{m.eventChars(m.chars(facts.chars))}</p>
              {facts.kind !== "delete" && <p className={styles.eventNote}>{`${m.eventCited(facts.cited, facts.paragraphs > 1)} ${m.eventLater(facts.later, facts.paragraphs > 1)}`}</p>}
              {/* "Nastavi" only plays on; on the last step there is nothing to play, so it is not shown. */}
              {next !== null && <button ref={goRef} type="button" className="btn" onClick={() => { setStoppedAt(null); setPlaying(true); playRef.current?.focus(); }}>{m.eventGo}</button>}
            </section>
          )}
        </aside>
      </div>
      <div className={styles.bar} role="group" aria-label={m.controlsLabel}>
        <div className={styles.barIn}>
          <button ref={playRef} type="button" className={styles.play} data-play aria-pressed={playing} aria-label={playing ? m.stop : m.play} disabled={steps.length === 0} onClick={toggle}>
            <span aria-hidden="true">{playing ? "❚❚" : "▶"}</span>
          </button>
          {steps.length > 0 && (
            <div className={styles.track} style={{ "--pct": `${percent}%` } as CSSProperties}>
              <label htmlFor="rp-r" className="visually-hidden">{m.slider}</label>
              <input type="range" id="rp-r" min={0} max={steps.length - 1} value={place} aria-valuetext={m.sliderValue(steps[place]!, player.total)}
                list={spans.length > 0 ? "rp-marks" : undefined} onChange={(e) => seek(steps[e.currentTarget.valueAsNumber] ?? null)} />
              <div className={styles.overlay}>
                {spans.map((s) => {
                  const at = markPercent(steps, steps.find((step) => step >= s.first && step <= s.last) ?? -1);
                  return at === null || at === 0 ? null : <span key={`s${s.number}`} aria-hidden="true" className={styles.tick} style={{ left: `${at}%` }} />;
                })}
                {marks.length > 0 && (
                  <ul className={styles.markList} aria-label={m.marksLabel}>
                    {marks.map((mark) => {
                      const at = markPercent(steps, mark.index);
                      if (at === null) return null;
                      const label = (mark.kind === "paste" ? m.markPaste : m.markDelete)(mark.index, m.chars(mark.chars));
                      // The more characters came in at once, the larger the mark (Daniel 10. 12.).
                      return (
                        <li key={mark.index} style={{ left: `${at}%`, "--mk": `${markSize(mark.chars)}px` } as CSSProperties}>
                          <button type="button" className={mark.kind === "paste" ? styles.markPaste : styles.markDelete} aria-label={label} title={label}
                            aria-current={mark.index === n ? "step" : undefined} onClick={() => seek(mark.index)} />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
              {spans.length > 0 && (
                <datalist id="rp-marks" aria-label={m.markersLabel}>
                  {spans.flatMap((s) => {
                    const at = steps.findIndex((step) => step >= s.first && step <= s.last);
                    return at < 0 ? [] : [<option key={s.number} value={at} label={m.markerLabel(s.number)} />];
                  })}
                </datalist>
              )}
            </div>
          )}
          <span className={styles.time}>{m.position(hereSession?.number ?? null, percent)}</span>
          <select className={styles.speed} aria-label={m.speed} value={speed} onChange={(e) => setSpeed(parseSpeed(e.currentTarget.value))}>
            {SPEEDS.map((s) => <option key={s} value={s}>{`${s}x`}</option>)}
          </select>
        </div>
        <div className={styles.legend}>
          {marks.length > 0 && <span><i aria-hidden="true" className={styles.keyPaste} />{m.legendPaste}</span>}
          {marks.some((mark) => mark.kind === "delete") && <span><i aria-hidden="true" className={styles.keyDelete} />{m.legendDelete}</span>}
          {spans.length > 1 && <span><i aria-hidden="true" className={styles.keySession} />{m.legendSession}</span>}
          <label className={styles.pause}>
            <input type="checkbox" checked={pauseAtMarks} onChange={(e) => setPauseAtMarks(e.currentTarget.checked)} />
            {m.pauseAtMarks}
          </label>
        </div>
      </div>
      <p aria-live="polite" role="status" className={styles.status}>
        <b>{m.sliderValue(n, player.total)}</b>
        {tag !== null && <>, {m.sourceLead} <span className={replayStyles.srcTag}>{tag.text}</span></>}
        {here.length > 0 && <>, <span className={replayStyles.srcTag}>{m.sourceGap}</span></>}
        <span className="visually-hidden"> {spoken}</span>
      </p>
      {here.map((g) => {
        const words = gapWords(g.gap, g.beforeIndex);
        return <div key={`${g.gap}-${g.beforeIndex}`} className={replayStyles.gap} role="note"><strong>{t.gapTitle}</strong><span>{words.text}</span>{words.note !== null && <span>{words.note}</span>}</div>;
      })}
      {/* Under the bar, side by side: the work's totals and its sessions (Daniel 10. 12.). The totals carry no count of
          characters by origin (D-127, Rječnik): only the count of sessions and of changes. */}
      {spans.length > 0 && (
        <div className={styles.summary}>
          <section className={styles.sideCard} aria-labelledby="rp-totals">
            <h2 id="rp-totals" className={styles.sideTitle}>{m.totalsTitle}</h2>
            <dl className={styles.totals}>
              <dt>{m.totalsSessions}</dt><dd>{spans.length}</dd>
              <dt>{m.totalsChanges}</dt><dd>{player.total}</dd>
            </dl>
          </section>
          <section className={styles.sideCard} aria-labelledby="rp-side-sessions">
            <h2 id="rp-side-sessions" className={styles.sideTitle}>{m.sideSessionsTitle}</h2>
            <ul className={styles.sessionList}>{spans.map((s) => (
              <li key={s.number} aria-current={hereSession?.number === s.number ? "step" : undefined}>
                <span>{m.markerLabel(s.number)}<br /><small>{sessionDate(s.startedAt)}</small></span>
                <span>{m.sessionLength(sessionMinutes(s))}</span>
              </li>
            ))}</ul>
          </section>
        </div>
      )}
      {/* The rest of the controls and notes, closed until asked for (Daniel 10. 12.: fewer frames). */}
      <details className={styles.more}>
      <summary>{m.moreTitle}</summary>
      <div className={stack.stack}>
      <div className={styles.ctl}>
        <button type="button" className={"btn secondary"} disabled={prev === null} onClick={() => seek(prev)}>{m.previous}</button>
        <button type="button" className={"btn secondary"} disabled={next === null} onClick={() => seek(next)}>{m.next}</button>
        <label className={page.inline}><span className="lbl">{m.jump}</span>
          {spans.length === 0 ? (
            <select className="input" disabled aria-describedby="rp-jump-note" value="">
              <option value="">{m.jumpUnavailable}</option>
            </select>
          ) : (
            <select className="input" value="" onChange={(e) => { if (e.currentTarget.value !== "") jumpTo(Number(e.currentTarget.value)); }}>
              <option value="">{m.jumpChoose}</option>
              {spans.map((s) => <option key={s.number} value={s.number}>{m.jumpOption(s.number, sessionDate(s.startedAt))}</option>)}
            </select>
          )}
        </label>
      </div>
      {spans.length === 0 && <p id="rp-jump-note" className={replayStyles.meta}>{m.jumpNote}</p>}
      <p className={replayStyles.meta}>{m.keys}</p>
      {spans.length > 0 && <p className={replayStyles.meta}>{m.markersNote(spans.map((s) => `${m.markerLabel(s.number)} (${s.first})`).join(", "))}</p>}
      {onlySpan !== null && <p className={replayStyles.meta} role="status">{m.sessionOnlyNote(onlySpan.number)}</p>}
      </div>
      </details>

      {shownId !== null && (
        <section className={replayStyles.card} aria-labelledby="replay-history">
          <h2 id="replay-history" className={replayStyles.cardTitle}>{shownOrdinal === null ? t.historyTitleDeleted : fill(t.historyTitle, { k: shownOrdinal })}</h2>
          {rows.length === 0 ? <p className={replayStyles.meta}>{t.historyNone}</p> : (
            // Scrolls sideways on a narrow screen, so it takes keyboard focus (WCAG 2.1.1).
            <div className={replayStyles.tableWrap} tabIndex={0} role="region" aria-labelledby="replay-history">
              <table className={replayStyles.table}>
                <thead><tr><th scope="col">{t.historyVersion}</th><th scope="col">{t.historyReplaced}</th><th scope="col">{t.historyOrigin}</th></tr></thead>
                <tbody>{rows.map((row, i) => row.row === "gap"
                  ? <tr key={i}><td colSpan={3} className={replayStyles.gapRow}>{row.text}</td></tr>
                  : <tr key={i}><td>{`${row.label}: ${row.text}`}</td><td>{row.replacedBy}</td><td><span className={replayStyles.srcTag}>{row.source}</span></td></tr>)}</tbody>
              </table>
            </div>
          )}
          <p className={replayStyles.meta}>{t.historyNote}</p>
        </section>
      )}
      <section className={replayStyles.card} aria-labelledby="replay-scope">
        <h2 id="replay-scope" className={replayStyles.cardTitle}>{t.scopeTitle}</h2>
        <div className={replayStyles.row}>
          <SegmentedControl slide label={t.scopeTitle} value={scoped === null ? "whole" : "one"}
            options={[{ value: "whole", label: t.scopeWhole }, { value: "one", label: t.scopeOne }]}
            onChange={(v) => { if (v === "whole") choose(null); else choose(listed(change?.blockIds[0]) ?? finalNodes[0]?.id ?? null); }} />
          <label className={replayStyles.meta} htmlFor="replay-paragraph">{t.paragraph}</label>
          <select id="replay-paragraph" className={replayStyles.select} value={scoped ?? ""} disabled={scoped === null} onChange={(e) => choose(e.currentTarget.value)}>
            {finalNodes.map((node, i) => <option key={node.id} value={node.id}>{paragraphOption(i + 1, node)}</option>)}
            {deleted.map((id) => <option key={id} value={id}>{deletedOption(player.paragraphHistory(id))}</option>)}
          </select>
        </div>
        <p className={replayStyles.meta}>{t.scopeNote}</p>
        {steps.length === 0 && <p className={replayStyles.meta}>{t.scopeNone}</p>}
      </section>
      {spans.length > 0 && (
        <section className={replayStyles.card} aria-labelledby="replay-sessions">
          <h2 id="replay-sessions" className={replayStyles.cardTitle}>{m.sessionsTitle}</h2>
          <p className={replayStyles.meta}>{m.sessionsIntro}</p>
          <div className={replayStyles.row}>
            <SegmentedControl slide label={m.playScope} value={onlySpan === null ? "whole" : "one"}
              options={[{ value: "whole", label: m.playWhole }, { value: "one", label: m.playOne }]}
              onChange={(v) => { if (v === "whole") setOnly(null); else playOnly((hereSession ?? spans[0]!).number); }} />
            <label className={replayStyles.meta} htmlFor="replay-session">{m.playSession}</label>
            <select id="replay-session" className={replayStyles.select} value={onlySpan?.number ?? ""} disabled={onlySpan === null}
              onChange={(e) => playOnly(Number(e.currentTarget.value))}>
              {spans.map((s) => <option key={s.number} value={s.number}>{m.jumpOption(s.number, sessionDate(s.startedAt))}</option>)}
            </select>
          </div>
          <ul className={replayStyles.gapList}>{spans.map((s) => (
            <li key={s.number}>
              <span>{m.sessionRow(s.number, sessionDate(s.startedAt), `${m.sessionLength(sessionMinutes(s))}, ${m.sessionChanges(s.first, s.last)}`)}</span>
              {hereSession?.number === s.number
                ? <span className={replayStyles.meta}>{m.sessionNow}</span>
                : <button type="button" className={"btn secondary"} onClick={() => jumpTo(s.number)}>{m.sessionGo(s.number)}</button>}
            </li>
          ))}</ul>
          <p className={replayStyles.meta}>{m.timeNote}</p>
        </section>
      )}
      {gaps.length > 0 && (
        <section className={replayStyles.card} aria-labelledby="replay-gaps">
          <h2 id="replay-gaps" className={replayStyles.cardTitle}>{gaps.length === 1 ? t.gapTitle : t.gapsTitle}</h2>
          <ul className={replayStyles.gapList}>{gaps.map((g) => {
            const words = gapWords(g.gap, g.beforeIndex);
            return (
              <li key={`${g.gap}-${g.beforeIndex}`}><span>{words.text}</span>
                {words.target !== null && words.target >= 1 && (
                  <button type="button" className={"btn secondary"} onClick={() => { setScoped(null); seek(words.target); }}>{fill(t.goTo, { n: words.target })}</button>
                )}
              </li>
            );
          })}</ul>
        </section>
      )}
    </div>
  );
}

/** N-09 page: the shared page frame, the state of the reading, the player (controls card, sheet, history, scope) and the foot line. */
export default function ReplayPage({ documentId, session, workHref }: { documentId: string; session: SessionMark | null; workHref: string }) {
  const { outcome, retry } = useReplay(documentId, session);
  // F4-NAS-R12: the student, the kind of work and the assignment's title under the heading.
  const crumb = useTaskCrumb(documentId);
  let body: ReactNode;
  if (outcome.kind === "loading") body = <PageState kind="loading" label={m.loading} />;
  else if (outcome.kind === "ok") {
    const { player, sessions } = outcome;
    body = player.total === 0 && !player.entries.some((e) => e.entry === "gap")
      ? <PageState kind="empty" text={m.empty} />
      : (
        <>
          <N09Player key={documentId} player={player} sessions={sessions} intro={sessions.length > 0 ? m.introSessions : m.intro} />
          <p className="meta">{m.foot}</p>
        </>
      );
  } else if (outcome.kind === "unavailable") body = <PageState kind="error" text={m.error} retryLabel={m.retry} onRetry={retry} />;
  else body = <PageState kind="empty" text={outcome.kind === "notFound" ? t.notFound : t.signedOut} />;
  return <PageFrame title={m.title} lede={crumb} back={{ href: workHref, label: m.backToWork }}>{body}</PageFrame>;
}
