"use client";

/**
 * The replay of one work (DAN-537, rb 261; S-34 and N-09): the student's page
 * and the teacher's page both render this one component over the same
 * `loadReplay`, so both see the same player drawn by the same code (PRODUCT §5
 * rule 5). `student` changes two sentences addressed to the student and
 * nothing in the player. The player steps through changes by their place
 * only: no clock, no tempo, no session times (D-143, D-239). Gaps in the
 * record are shown where they stand and listed, never filled (rb 261). The
 * text is read-only React text (D-34). Written with `createElement`, like
 * `LiveText`, so the unit test renders it.
 */

import { Timeline } from "@ductura/ui";
import {
  createElement as h, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode,
} from "react";

import { loadReplay, type ReplayBeginning, type ReplayOutcome } from "@/client/replay";
import { watchSessionEnd, type SessionWatch } from "@/client/session-end";
import type { SessionMark } from "@/client/session-marks";
import { blockRuns } from "@/components/shell/manuscript-blocks";
import SheetFrame from "@/components/shell/SheetFrame";
import type { DocumentNode, DocumentNodeV3 } from "@/domain/document";
import { editText } from "@/client/replay-record/replay-footnotes";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { messagesHr } from "@/lib/i18n/messages.hr";

import {
  noReplayWords,
  atomLabel, changeAt, deletedOption, deletedParagraphs, describeChange, fill, gapWords, historyRows, nearestStep, nodeText, paragraphOption,
  changeSourceLabel, paragraphEdits, replayBlocks, annotationLabel, describeMove, movedBlocks, replaySources, splitByEdit, stepsOf, timelineOf,
  type ChangePart, type ParagraphEdit,
} from "./replay-view";
import { ReplayChecked, checkingOf, type ReplayChecking } from "./ReplayChecked";
import styles from "./ReplayView.module.css";
import type { ReceiptScope } from "./receipt-read";

const t = messagesHr.replay;

type Player = Extract<ReplayPlayer, { ok: true }>;
/** While the record is read and checked, `beginning` is the text of its first part, when there is one (ARH-R1). */
type Outcome = ReplayOutcome | { kind: "loading"; beginning?: ReplayBeginning; checking?: ReplayChecking };

/** The replay of `documentId` while mounted; nothing more is read once the session ends here. */
export function useReplay(documentId: string, session: SessionMark | null, submitted?: ReceiptScope & { revision: number }) {
  const [ended, setEnded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const watchRef = useRef<SessionWatch | null>(null);
  const tag = session?.tag ?? null;
  const at = session?.at ?? 0;
  useLayoutEffect(() => {
    const watch = watchSessionEnd(tag === null ? null : { tag, at }, () => setEnded(true));
    watchRef.current = watch;
    return () => {
      watch.close();
      if (watchRef.current === watch) watchRef.current = null;
    };
  }, [tag, at]);
  // Asked right before every request: false once the session has ended (F-093).
  const current = useCallback(() => !(watchRef.current?.ended() ?? false), []);
  const revision = submitted?.revision;
  const studentAssignment = submitted?.role === "student" ? submitted.assignmentId : null;
  // A return to the same session and work is a new read, even if the intervening read never finished.
  const key = useMemo(() => ({ documentId, tag, attempt, revision, studentAssignment }),
    [documentId, tag, attempt, revision, studentAssignment]);
  // The last answer and the reading it answers; any other reading is still loading.
  const [read, setRead] = useState<{ key: typeof key; outcome: ReplayOutcome } | null>(null);
  // A denial during an explicit receipt check belongs to this read and this
  // player only. It must not close a newer attempt at the same revision.
  const denyReceipt = useCallback((player: Player) => {
    setRead(active => active?.key === key && active.outcome.kind === "ok" && active.outcome.player === player
      ? { key, outcome: { kind: "unavailable" } } : active);
  }, [key]);
  // Kept apart from the answer, so the first part of a record can never stand for the checked whole.
  const [early, setEarly] = useState<{ key: typeof key; beginning: ReplayBeginning } | null>(null);
  const [checked, setChecked] = useState<{ key: typeof key; checking: ReplayChecking } | null>(null);
  useEffect(() => {
    if (ended) return;
    let live = true;
    // Asked again when the answer lands: an end heard by no event still keeps it off the page.
    const showBeginning = (beginning: ReplayBeginning | null) => {
      if (live && current()) setEarly(beginning === null ? null : { key, beginning });
    };
    // The page is drawn again only when the share it shows changes.
    const progress = (done: number, total: number) => {
      if (!live || !current()) return;
      const checking = checkingOf(done, total);
      setChecked((last) => (last?.key === key && last.checking.percent === checking.percent ? last : { key, checking }));
    };
    const request = revision === undefined ? loadReplay(documentId, () => live && current(), undefined, showBeginning, progress)
      : import("./receipt-read").then(({ readReceiptReplay }) => readReceiptReplay(documentId, revision,
        studentAssignment === null ? { role: "teacher" } : { role: "student", assignmentId: studentAssignment },
        () => live && current(), showBeginning, progress));
    request.then(
      (outcome) => { if (live && current()) setRead({ key, outcome }); },
      () => { if (live && current()) setRead({ key, outcome: { kind: "unavailable" } }); },
    );
    return () => { live = false; };
  }, [documentId, current, ended, key, revision, studentAssignment]);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);
  // D-118: once the session has ended in this browser the record is gone from the page.
  const outcome: Outcome = read !== null && read.key === key ? read.outcome
    : {
      kind: "loading",
      ...(early !== null && early.key === key && { beginning: early.beginning }),
      ...(checked !== null && checked.key === key && { checking: checked.checking }),
    };
  // `current` goes out too, so a page that reads more about the same work asks under the same rule (F-093).
  return { outcome: ended ? ({ kind: "signedOut" } as const) : outcome, retry, current, denyReceipt };
}

/** The focus of the shown change: the paragraph it touched stays as it is, the others are dimmed (never a judgement, D-128). */
export type Focus = "on" | "dim" | "off";

export function Block({ node, focus, edit, sources }: { node: DocumentNodeV3; focus: Focus; edit: ParagraphEdit | null; sources: readonly unknown[] }) {
  let offset = 0;
  let removedDone = false;
  const children = node.children.map((child, i) => {
    // A citation, a footnote or a cross reference (v3) is shown, never left out (INT-23).
    if (child.type !== "text") return h("span", { key: i, "data-atom": child.type }, atomLabel(child, sources));
    const wrap = (inner: ReactNode): ReactNode => {
      let out = inner;
      if (child.marks.includes("italic")) out = h("em", null, out);
      if (child.marks.includes("bold")) out = h("strong", null, out);
      return out;
    };
    let content: ReactNode = wrap(child.text);
    if (edit !== null) {
      // Word by word: what the change took out is struck through, what it put in is marked.
      const split = splitByEdit(child.text, offset, edit, removedDone);
      removedDone = split.removedDone;
      content = split.pieces.map((piece, k) => piece.kind === "removed" ? h("del", { key: k, className: styles.removed }, wrap(piece.text))
        : piece.kind === "inserted" ? h("ins", { key: k, className: styles.inserted }, wrap(piece.text))
        : h("span", { key: k }, wrap(piece.text)));
    }
    offset += [...child.text].length;
    return h("span", { key: i }, content);
  });
  const className = focus === "on" ? styles.focus : focus === "dim" ? styles.dim : undefined;
  const props = { "data-node-id": node.id, className, "data-focus": focus === "off" ? undefined : focus };
  if (node.type === "paragraph" || node.type === "quote") return h("p", props, ...children);
  if (node.type === "bulletItem") return h("li", props, ...children);
  // The page has its own h1, so the work's levels 1 to 3 are h2 to h4.
  return h(node.level === 1 ? "h2" : node.level === 2 ? "h3" : "h4", props, ...children);
}

function Text({ nodes, touched, edits, sources }: {
  nodes: readonly DocumentNodeV3[]; touched: ReadonlySet<string>; edits: ReadonlyMap<string, ParagraphEdit>; sources: readonly unknown[];
}) {
  // Nothing is dimmed at the start of the record, nor when no paragraph of this text was touched.
  const anyTouched = nodes.some((node) => touched.has(node.id));
  const block = (node: DocumentNodeV3) => h(Block, {
    key: node.id, node, sources, edit: edits.get(node.id) ?? null,
    focus: !anyTouched ? "off" : touched.has(node.id) ? "on" : "dim",
  });
  return h(SheetFrame, null, h(
    "div",
    { className: `manuscript ${styles.text}`, role: "document", "aria-label": t.sheetLabel },
    // blockRuns reads only the block types, which v3 shares with v1.
    ...blockRuns([...nodes] as DocumentNode[]).map((run) =>
      run.kind === "list" ? h("ul", { key: run.items[0]!.id }, ...run.items.map(block))
        : run.kind === "quote" ? h("blockquote", { key: run.items[0]!.id }, ...run.items.map(block))
        : block(run.node)),
  ));
}

const ordinalIn = (nodes: readonly DocumentNodeV3[] | null, id: string): number | null => {
  const i = nodes?.findIndex((node) => node.id === id) ?? -1;
  return i < 0 ? null : i + 1;
};

function GapMark({ text, note }: { text: string; note: string | null }) {
  return h("div", { className: styles.gap, role: "note" }, h("strong", null, t.gapTitle), h("span", null, text),
    note === null ? null : h("span", null, note));
}

/** The player over one verified record; `n` is the change shown, 0 the start of the record. */
export function ReplayPlayerView({ player }: { player: Player }) {
  const [n, setN] = useState(player.total);
  const [scoped, setScoped] = useState<string | null>(null);

  const finalNodes = useMemo(() => replayBlocks(player.documentAt(player.total)) ?? [], [player]);
  const nodes = useMemo(() => replayBlocks(player.documentAt(n)), [player, n]);
  const priorNodes = useMemo(() => (n > 0 ? replayBlocks(player.documentAt(n - 1)) : null), [player, n]);
  const change = useMemo(() => player.entries.flatMap((e) =>
    e.entry === "change" && e.change.index === n ? [e.change] : [])[0] ?? null, [player, n]);
  const gaps = useMemo(() => player.entries.flatMap((e) => (e.entry === "gap" ? [e] : [])), [player]);
  // Paragraphs the record touched that the final text no longer holds: listed after the others.
  const deleted = useMemo(() => deletedParagraphs(
    player.entries.flatMap((e) => (e.entry === "change" ? [e.change] : [])),
    new Set(finalNodes.map((node) => node.id)),
  ), [player, finalNodes]);

  const steps = useMemo(() => stepsOf(player.total, scoped === null ? null : player.paragraphHistory(scoped)), [player, scoped]);
  // The paragraph whose history is shown: the chosen one, else the first one this change touched.
  const shownId = scoped ?? change?.blockIds[0] ?? null;
  const shownHistory = useMemo(() => (shownId === null ? null : player.paragraphHistory(shownId)), [player, shownId]);
  const touchedHistories = useMemo(
    () => (change?.blockIds ?? []).map((id) => ({ id, history: player.paragraphHistory(id) })), [player, change]);
  const place = steps.length === 0 ? -1 : nearestStep(steps, n);
  const go = (to: number) => setN(Math.max(0, Math.min(player.total, to)));

  if (nodes === null) return h("p", { className: styles.state, role: "alert" }, t.unavailable);

  // Null: the paragraph is in neither this step's text nor the one before, so it is named as deleted.
  const ordinal = (id: string) => ordinalIn(nodes, id) ?? ordinalIn(priorNodes, id);
  const shownOrdinal = shownId === null ? null : ordinal(shownId);
  const parts: ChangePart[] = touchedHistories.flatMap(({ id, history }) => {
    const entry = history.find((e) => e.entry === "change" && e.index === n);
    return entry?.entry === "change" ? [{ ordinal: ordinal(id), ...editText(entry) }] : [];
  });
  const edits = n > 0 ? paragraphEdits(touchedHistories, n, nodes) : new Map<string, ParagraphEdit>();
  const moved = change === null || priorNodes === null ? [] : movedBlocks(priorNodes, nodes);
  const live = n === 0 || change === null ? t.startLive
    : moved.length > 0 ? describeMove(n, moved, nodes) : describeChange(n, change.kind, parts, change);

  const shownNode = nodes.find((node) => node.id === shownId);
  const rows = shownHistory === null ? [] : historyRows(shownHistory, n, shownNode === undefined ? null : nodeText(shownNode));
  const here = gaps.filter((g) => g.beforeIndex === n || (g.beforeIndex === n + 1 && (g.gap === "not_resumed" || n === 0)));

  // Only a paragraph the select lists can be chosen: those of the final text, then the deleted ones.
  const listed = (id: string | undefined) => (id !== undefined && (finalNodes.some((node) => node.id === id) || deleted.includes(id)) ? id : undefined);
  const choose = (id: string | null) => {
    setScoped(id);
    if (id === null) return;
    const own = stepsOf(player.total, player.paragraphHistory(id));
    if (own.length > 0) setN(own[nearestStep(own, n)]!);
  };
  const scopeButton = (label: string, on: boolean, act: () => void) =>
    h("button", { type: "button", className: on ? "btn" : `btn ${styles.secondary}`, "aria-pressed": on, onClick: act }, label);
  const position = n === 0 ? t.start : fill(t.position, { n, total: player.total });

  return h(
    "div",
    { className: styles.player },
    change === null ? null : h("p", { className: styles.srcLine },
      h("span", null, t.sourceLine), h("span", { className: styles.srcTag }, annotationLabel(change) ?? (moved.length > 0 ? t.movedLabel : changeSourceLabel(change)))),
    ...here.map((g) => {
      const words = gapWords(g.gap, g.beforeIndex);
      return h(GapMark, { key: `${g.gap}-${g.beforeIndex}`, text: words.text, note: words.note });
    }),
    // KR-V4-RESOLUTION: this change kept the text of one device over a conflict; the other device's changes stay before it.
    change?.resolution === undefined ? null : h("div", { className: styles.gap, role: "note" },
      h("strong", null, t.resolutionTitle), h("span", null, t.resolutionText), h("span", null, t.resolutionNote)),
    h(Text, { nodes, touched: new Set(n > 0 ? change?.blockIds ?? [] : []), edits, sources: replaySources(player.documentAt(n)) }),
    shownId === null ? null : h(
      "section",
      { className: styles.card, "aria-labelledby": "replay-history" },
      h("h2", { id: "replay-history", className: styles.cardTitle }, shownOrdinal === null
        ? t.historyTitleDeleted : fill(t.historyTitle, { k: shownOrdinal })),
      rows.length === 0 ? h("p", { className: styles.meta }, t.historyNone) : h(
        "div",
        // Scrolls sideways on a narrow screen, so it takes keyboard focus (WCAG 2.1.1).
        { className: styles.tableWrap, tabIndex: 0, role: "region", "aria-labelledby": "replay-history" },
        h("table", { className: styles.table },
          h("thead", null, h("tr", null,
            h("th", { scope: "col" }, t.historyVersion), h("th", { scope: "col" }, t.historyReplaced),
            h("th", { scope: "col" }, t.historyOrigin))),
          h("tbody", null, ...rows.map((row, i) => row.row === "gap"
            ? h("tr", { key: i }, h("td", { colSpan: 3, className: styles.gapRow }, row.text))
            : h("tr", { key: i },
              h("td", null, `${row.label}: ${row.text}`), h("td", null, row.replacedBy),
              h("td", null, h("span", { className: styles.srcTag }, row.source)))))),
      ),
      h("p", { className: styles.meta }, t.historyNote),
    ),
    h(
      "section",
      { className: styles.card, "aria-labelledby": "replay-scope" },
      h("h2", { id: "replay-scope", className: styles.cardTitle }, t.scopeTitle),
      h("div", { className: styles.row },
        scopeButton(t.scopeWhole, scoped === null, () => choose(null)),
        scopeButton(t.scopeOne, scoped !== null, () => choose(listed(change?.blockIds[0]) ?? finalNodes[0]?.id ?? null)),
        h("label", { className: styles.meta, htmlFor: "replay-paragraph" }, t.paragraph),
        h("select", {
          id: "replay-paragraph",
          className: styles.select,
          value: scoped ?? "",
          disabled: scoped === null,
          onChange: (event: { target: { value: string } }) => choose(event.target.value),
        }, ...finalNodes.map((node, i) => h("option", { key: node.id, value: node.id }, paragraphOption(i + 1, node))),
        ...deleted.map((id) => h("option", { key: id, value: id }, deletedOption(player.paragraphHistory(id))))),
      ),
      h("p", { className: styles.meta }, t.scopeNote),
    ),
    h(
      "div",
      { className: styles.controls, role: "group", "aria-label": t.controls },
      // The player of @ductura/ui over the positions of the chosen scope: the whole text is every
      // change, one paragraph only the changes that touched it (index 0 is the start of the record).
      steps.length === 0 ? h("p", { className: styles.meta }, t.scopeNone) : h(Timeline, {
        ...timelineOf(scoped === null, steps, n, place),
        onChange: (to: number) => go(changeAt(scoped === null, steps, to) ?? n),
      }),
      h("p", { className: styles.live, role: "status", "aria-live": "polite" }, live),
      h("p", { className: styles.meta }, t.stepNote),
    ),
    gaps.length === 0 ? null : h(
      "section",
      { className: styles.card, "aria-labelledby": "replay-gaps" },
      h("h2", { id: "replay-gaps", className: styles.cardTitle }, gaps.length === 1 ? t.gapTitle : t.gapsTitle),
      h("ul", { className: styles.gapList }, ...gaps.map((g) => {
        const words = gapWords(g.gap, g.beforeIndex);
        return h("li", { key: `${g.gap}-${g.beforeIndex}` }, h("span", null, words.text), words.target === null ? null
          : h("button", { type: "button", className: `btn ${styles.secondary}`, onClick: () => { setScoped(null); go(words.target!); } },
            fill(t.goTo, { n: words.target })));
      })),
    ),
  );
}

export type ReplayViewProps = { documentId: string; session: SessionMark | null; student: boolean };

/** The intro, the state of the reading, the player, and the two notes every replay carries. */
export default function ReplayView({ documentId, session, student }: ReplayViewProps) {
  const { outcome, retry } = useReplay(documentId, session);
  let body: ReactNode;
  if (outcome.kind === "loading") {
    body = h("div", { "aria-busy": true },
      h("p", { className: styles.state, role: "status" }, t.loading),
      outcome.checking === undefined ? null : h(ReplayChecked, outcome.checking),
      ...["80", "60", "40"].map((w) => h("div", { key: w, className: `${styles.skel} ${styles[`w${w}`]}` })));
  } else if (outcome.kind === "ok") {
    const { player } = outcome;
    body = player.total === 0 && !player.entries.some((e) => e.entry === "gap")
      ? h("p", { className: styles.state }, t.empty)
      : h(ReplayPlayerView, { key: documentId, player });
  } else if (outcome.kind === "unavailable" || outcome.kind === "damaged") {
    body = h("div", { className: styles.card, role: "alert" },
      h("p", null, noReplayWords(outcome, t.unavailable)), student ? h("p", { className: styles.meta }, t.unavailableStudent) : null,
      h("p", null, h("button", { type: "button", className: `btn ${styles.secondary}`, onClick: retry }, t.retry)));
  } else {
    body = h("p", { className: styles.state, role: "alert" }, outcome.kind === "notFound" ? t.notFound : t.signedOut);
  }
  return h(
    "div",
    { className: styles.replay },
    h("div", { className: styles.intro },
      h("p", { className: styles.lead }, t.intro),
      h("p", null, student ? `${t.purpose} ${t.sameView}` : t.purpose)),
    body,
    h("p", { className: styles.note }, t.note),
    h("p", { className: styles.foot }, t.foot),
  );
}
