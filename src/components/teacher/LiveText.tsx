"use client";

/**
 * The live text of one work as its teacher sees it (DAN-86, D-142; route
 * GET /api/live/<id>, BACKEND 4.12), and the only place that draws it, in
 * the teacher's `LiveWorkView`. The text is the last state the
 * student published, read through one `startLiveReader`, which shows only
 * the exact document its ETag names. It is React text, read-only: nothing
 * here writes to the document (D-34). The host supplies the rich v4 renderer. The connection line speaks about this
 * page's own requests, never about the student (4.12 t. 8). Written with
 * `createElement` like `SummaryCardBody`, so the unit test renders it.
 *
 * Document v3 (INT-26): the text of a v3 work is drawn the same way; a
 * footnote reads "[fusnota: …]" in its place, as in the version history, a
 * citation names its source and a cross reference its heading. Such a label
 * is `data-atom` text, never part of a block's text for comment anchors.
 */

import {
  createElement as h, Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type Ref,
} from "react";

import { startLiveReader, type LiveView } from "@/client/live-reader";
import { watchSessionEnd, type SessionWatch } from "@/client/session-end";
import type { SessionMark } from "@/client/session-marks";
import { blockRuns } from "@/components/shell/manuscript-blocks";
import SheetFrame from "@/components/shell/SheetFrame";
import type { CanonicalDocumentV4Plus, DocumentNode, FieldNode } from "@/domain/document";
import { fieldTexts } from "@/domain/document/fields";
import { citedSourcesOf, type DocumentSourceV5 } from "../../../packages/editor-core/src/document/document/schema";
import { footnoteWords } from "../../../packages/editor-core/src/document/citation/footnote-words";
import { messagesHr } from "@/lib/i18n/messages.hr";

import { ageWords, liveAge, withWhen } from "./live-age";
import { blockSegments, blockText, commentBlocks, type LiveAtom, type LiveBlock, type LiveTextDocument, type TextRange } from "./comment-place";
import styles from "./LiveWorkView.module.css";
import type { PlacedThread } from "./TeacherComments";

const t = messagesHr.liveView;

const INITIAL: LiveView = { document: null, hash: null, empty: false, connection: "loading", submitted: false };

const TONE: Record<LiveView["connection"], string> = {
  loading: "progress", live: "ok", retrying: "warn", paused: "warn", signedOut: "error", notFound: "error",
};

/** True once nothing more is shown: the session ended here or the work is not this account's. */
export function liveStopped(view: LiveView): boolean {
  return view.connection === "signedOut" || view.connection === "notFound";
}

function showsSubmission(view: LiveView): boolean {
  return !liveStopped(view) && view.document !== null && view.submitted;
}

/** The page's clock, ticking every few seconds while mounted so an age line keeps moving. */
function useNow(tickMs = 5000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), tickMs);
    return () => clearInterval(id);
  }, [tickMs]);
  return now;
}

/** The connection belongs to this reader, or labels the immutable submitted revision. */
export function LiveTextStatus({ view, now, showAge = false }: { view: LiveView; now?: number; showAge?: boolean }) {
  const submitted = showsSubmission(view);
  const clock = useNow();
  const age = showAge && view.sharedRevision === undefined ? liveAge(view, now ?? clock) : null;
  const words = age && ageWords(age.ageMs, { lessThanMinute: t.age.lessThanMinute, minutes: t.age.minutes, hours: t.age.hours });
  const ageLine = age && words
    ? [age.kind === "changed" ? withWhen(t.age.changed, words) : withWhen(t.age.sinceOpen, words), age.idle ? t.age.idle : null].filter(Boolean).join(" ")
    : null;
  return h("p", { className: styles.status },
    h("span", { className: "sync-chip", "data-tone": submitted ? "ok" : TONE[view.connection], role: "status" },
      h("span", { className: "sync-chip__dot", "aria-hidden": "true" }),
      submitted ? t.submitted : view.sharedRevision !== undefined ? t.shared(view.sharedRevision) : t.connection[view.connection]),
    ageLine === null ? null : h("span", { "data-live-age": age?.kind, className: styles.note }, " ", ageLine));
}

/** The ranges marked over the text: every placed comment thread that is not resolved. */
export function openMarks(placed: readonly PlacedThread[]): TextRange[] {
  return placed.flatMap((p) => (p.range && p.thread.state !== "resolved" ? [p.range] : []));
}

/** How a source is named in a citation: authors and year, as the version history names it. */
function sourceName(sources: readonly DocumentSourceV5[], sourceId: string): string {
  const source = sources.find((s) => s.id === sourceId);
  if (!source) return t.citationUnknown;
  // TEH-18: a standard is named by its designation.
  if (source.type === "standard") return source.standardNumber || source.title;
  if (!source.authors?.length || source.year === undefined) return source.title;
  const names = source.authors.map((a) => (a.kind === "person" ? a.family : a.name)).filter(Boolean).join(", ");
  return [names, String(source.year)].filter(Boolean).join(" ");
}

type FieldText = ReturnType<typeof fieldTexts>;

/** The words an atom of a v3 text reads as, in its place (INT-26); the history's own forms. */
export function atomLabel(atom: LiveAtom | FieldNode, doc: LiveTextDocument, fieldText?: FieldText): string {
  if (atom.type === "field") return (fieldText ?? fieldTexts(doc as CanonicalDocumentV4Plus))(atom);
  const sources = doc.schemaVersion === 1 ? [] : doc.sources;
  const cite = (citation: Extract<LiveAtom, { type: "citation" }>) => {
    if (doc.schemaVersion !== 5) return `[${sourceName(sources, citation.sourceId)}${citation.locator ? `, ${citation.locator}` : ""}]`;
    const units = { page: "str.", chapter: "pogl.", article: "čl.", paragraph: "st.", point: "t." };
    return "[" + citedSourcesOf(citation).map(part => {
      const shown = part.suppressAuthor ? sources.find(s => s.id === part.sourceId)?.title ?? t.citationUnknown
        : sourceName(sources, part.sourceId);
      const label = part.via ? part.via + ", cit. prema " + shown : shown;
      const at = part.locator && units[part.locatorKind ?? "page"] + " " + part.locator;
      return [part.prefix, label, at, part.suffix].filter(Boolean).join(" ");
    }).join("; ") + "]";
  };
  if (atom.type === "footnote") return ` [${t.footnote}: ${footnoteWords(atom, cite)}]`;
  if (atom.type === "citation") return ` ${cite(atom)}`;
  const target = doc.nodes.find((n) => n.id === atom.targetId);
  const heading = target?.type === "heading" ? blockText(target).trim() : "";
  return heading === "" ? ` [${t.crossReference}]` : ` [${t.crossReference}: ${heading}]`;
}

function Block({ node, ranges, doc, fieldText }: { node: LiveBlock; ranges: readonly TextRange[]; doc: LiveTextDocument; fieldText: FieldText }) {
  const children = blockSegments(node, ranges).map((segment, i) => {
    if ("atom" in segment) return h("span", { key: i, "data-atom": segment.atom.type },
      segment.atom.type === "inlineFormula" ? segment.atom.tex : atomLabel(segment.atom, doc, fieldText));
    let content: ReactNode = segment.text;
    // A line break is a newline of the text, so that a selection counts it; the style shows it.
    if (segment.text.includes("\n")) content = h("span", { style: { whiteSpace: "pre-wrap" } }, content);
    if (segment.marks.includes("italic")) content = h("em", null, content);
    if (segment.marks.includes("bold")) content = h("strong", null, content);
    return segment.marked ? h("mark", { key: i, className: styles.mark }, content) : h("span", { key: i }, content);
  });
  if (node.type === "codeBlock") return h("pre", { "data-node-id": node.id }, ...children);
  if (node.type === "paragraph" || node.type === "quote" || node.type === "orderedItem") return h("p", { "data-node-id": node.id }, ...children);
  if (node.type === "bulletItem") return h("li", { "data-node-id": node.id }, ...children);
  // The page has its own h1, so the work's levels 1 to 3 are h2 to h4.
  const heading = node.level === 1 ? "h2" : node.level === 2 ? "h3" : "h4";
  return h(heading, { "data-node-id": node.id }, ...children);
}

/** The live state of `documentId` while mounted; stops for good once the session ends here. */
export function useLiveView(documentId: string, session: SessionMark | null) {
  type Reading = LiveView & { awaitingPublication?: boolean };
  const [{ view, round }, setReading] = useState<{ view: Reading; round: number }>({ view: INITIAL, round: 0 });
  const [ended, setEnded] = useState(false);
  const watchRef = useRef<SessionWatch | null>(null);
  const tag = session?.tag ?? null;
  const at = session?.at ?? 0;
  // Child passive effects may read immediately, so install the guard first.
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
  // A submitted snapshot is immutable for one reader (#826 A5). Only a server-confirmed
  // return starts a new round. Keep the verified text under the draft until its first publication.
  const resumeReturnedWork = useCallback((nextRound: number) => {
    if (!current()) return;
    setReading((previous) => {
      const shown = previous.view;
      if (!shown.submitted || liveStopped(shown) || nextRound <= previous.round) return previous;
      return { round: nextRound, view: { ...shown, submitted: false, awaitingPublication: true,
        connection: "loading", shownAt: null, changedAt: null } };
    });
  }, [current]);
  useEffect(() => {
    if (ended) return;
    return startLiveReader({ documentId, audience: "teacher", current, onChange(next) {
      setReading((previous) => {
        if (previous.round !== round) return previous;
        if (previous.view.awaitingPublication && !liveStopped(next) && !next.empty) {
          const sameSubmission = next.submission
            ? next.submission.attempt === previous.view.submission?.attempt && next.submission.revision === previous.view.submission?.revision
            : next.hash === previous.view.hash;
          if (next.document === null || (next.submitted && sameSubmission))
            return { round, view: { ...previous.view, connection: next.connection } };
        }
        return { round, view: next };
      });
    } });
  }, [documentId, current, ended, round]);
  // D-118: once the session has ended in this browser the text is gone from the page.
  const shown: Reading = ended ? { ...INITIAL, connection: "signedOut" } : view;
  return { view: shown, current, resumeReturnedWork };
}

export type LiveTextProps = {
  view: LiveView;
  /** Ranges to mark, from `openMarks`. */
  marks: readonly TextRange[];
  /** Drawn in the sheet above the text; the student's page passes the work's h1. */
  heading?: ReactNode;
  textRef?: Ref<HTMLDivElement>;
  /** The teacher's selection, to comment on it (B-10). Handlers never enter the markup. */
  onSelect?: () => void;
  /** The app host supplies its rich v4 renderer inside the verified live sheet. */
  renderV4?: (document: CanonicalDocumentV4Plus, marks: readonly TextRange[]) => ReactNode;
  /** The app host's read-only editor sheet for a text of any version (dio 0); before `renderV4` and the blocks here. */
  renderText?: (document: LiveTextDocument, marks: readonly TextRange[]) => ReactNode;
  /** The workspace shell already contains the status and the shared sheet theme switch. */
  controlsInShell?: boolean;
  pendingReturnNote?: string;
  /** The teacher's page only: the age line beside the connection (the student's own view of it never says "student"). */
  showAge?: boolean;
};

/** The connection line, the sheet with the text, and the note beside a shown text. */
export default function LiveText({ view, marks, heading, textRef, onSelect, renderV4, renderText, controlsInShell = false, pendingReturnNote, showAge = false }: LiveTextProps) {
  const stopped = liveStopped(view);
  // Once for the whole text: the fields of a long work do not count its words each for itself.
  const fieldText = useMemo(() => fieldTexts((view.document ?? { nodes: [] }) as CanonicalDocumentV4Plus), [view.document]);
  // DAN-332: the submitted revision is never labelled live, and once shown it
  // keeps its label through this page's own failed requests (#826 A5).
  const submitted = showsSubmission(view);
  const placeholder = (line: string) => h("p", { className: "manuscript__placeholder" }, line);
  let text: ReactNode;
  if (stopped) text = placeholder(t.connection[view.connection]);
  else if (view.document) {
    const doc = view.document;
    const block = (node: LiveBlock) =>
      h(Block, { key: node.id, node, ranges: marks.filter((r) => r.nodeId === node.id), doc, fieldText });
    // Consecutive bullet items are one list, quote paragraphs one block quote (E1).
    // A v3 block has the same four types; only its children differ, which Block reads.
    text = renderText ? renderText(doc, marks) : doc.schemaVersion === 4 || doc.schemaVersion === 5
      ? (renderV4 ? renderV4(doc, marks) : commentBlocks(doc).map(block))
      : blockRuns(doc.nodes as readonly DocumentNode[]).map((run) =>
        run.kind === "list" ? h("ul", { key: run.items[0]!.id }, ...run.items.map(block))
          : run.kind === "quote" ? h("blockquote", { key: run.items[0]!.id }, ...run.items.map(block))
          : block(run.node));
  } else text = placeholder(view.empty ? t.empty : t.loading);

  return h(
    Fragment,
    null,
    controlsInShell ? null : h(LiveTextStatus, { view, showAge }),
    h(SheetFrame, {
      showThemeSwitch: !controlsInShell,
      children: h(Fragment, null,
        heading,
        h("div", {
          ref: textRef,
          className: `manuscript ${styles.text}`,
          role: "document",
          "aria-label": t.documentLabel,
          "aria-busy": view.connection === "loading",
          onMouseUp: onSelect,
          onKeyUp: onSelect,
        }, text)),
    }),
    // The note speaks about a shown text, so it stands only beside one.
    !stopped && view.document ? h("p", { className: styles.note }, submitted ? t.submittedNote : view.sharedRevision !== undefined ? t.sharedNote : pendingReturnNote ?? t.note) : null,
  );
}
