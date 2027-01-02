"use client";

// The "Promjene" tab of the right panel (REP-3, look of REPRODUKCIJA-IZGLED-2): flat rows by session and by chapter, each with
// the icon, the colour and the word of its kind. The row the replay stands in opens in place with its difference and its two
// actions. A long list is windowed: only the rows in view are drawn.
import { CellDetails, type CellChange } from "./CellChange";
import { useEffect, useMemo, useRef, useState } from "react";

import type { ChartEvent } from "./chart-event";
import { FormulaDetails, type FormulaChange } from "./FormulaChange";
import { KindIcon } from "./KindIcon";
import { insertedContentMessages as im } from "./inserted-content.messages.hr";
import { lookOfPin, type LookKind } from "./kinds";
import { kindMessages as km } from "./messages.hr";
import { sessionDate, type SessionSpan } from "./model";
import { brief, groupIndexAt, type ChangeGroup, type PinKind } from "./panel-model";
import { panelMessages as pm } from "./panel.messages.hr";
import type { Submissions } from "./submissions";
import panel from "./Panel.module.css";
import { groupWords, lastWords, type ChangedParagraph, type GroupWords } from "./whole-word";

/** Up to this many groups the whole list is drawn; above it only the window. */
export const WINDOW_ABOVE = 80;
/** The heights the windowed list counts with; the stylesheet gives the rows the same ones. */
const ROW = 68;
/** A change with no words of its own (a new paragraph, a format) is one line. */
const BARE = 45;
/** A name that says more than one event ("Vraćena verzija 2 kao verzija 6; …") takes a second line; a kind's own name never does. */
const LINE = 22;
const ONE_LINE = 24;
const SESSION = 44;
const CHAPTER = 35;
const SENT = 47;
const OVERSCAN = 8;
const VIEW_FALLBACK = 600;
const PHRASE = 64;
const LONG = 110;
/** What the session's name covers at the top of the list, and where in the view a followed change is brought. */
const COVERED = 36;
const FOLLOW_AT = 0.3;

const TITLE: Record<PinKind, string> = { type: pm.kindType, studio: pm.kindStudio, paste: pm.kindPaste, delete: pm.kindDelete, replace: pm.kindReplace, format: pm.kindFormat };
/** The one name of a group, for the list, the search, the card and its facts. Only the editor's own source is called typing. */
export const groupTitle = (g: Pick<ChangeGroup, "kind" | "annotation" | "untyped">): string => g.annotation ?? (!g.untyped ? TITLE[g.kind] : g.kind === "type" ? pm.kindAdded : pm.kindChanged);

export type ChangesProps = {
  groups: readonly ChangeGroup[];
  /** What each change did to the text of each paragraph, for the whole words a row shows. */
  paragraphs: ReadonlyMap<number, readonly ChangedParagraph[]>;
  /** Whether a change without text added a new empty paragraph; it is then called that. */
  /** The change the replay stands on, or null before the first one. */
  current: number | null;
  cell?: CellChange | null | undefined;
  formulas?: FormulaChange | null | undefined;
  chart?: ChartEvent | null | undefined;
  /** The recorded values of the picture or formula the current change moved in or out. */
  inserted?: readonly { name: string; value: string }[] | undefined;
  ordinalAt: (index: number, blockId: string) => number | null;
  peek: boolean;
  onPeek: (on: boolean) => void;
  onJump: (index: number) => void;
  onRepeat: (group: ChangeGroup) => void;
  /** The kind a change is shown as; without it a row takes the kind the list groups by. */
  kinds?: ReadonlyMap<number, LookKind> | undefined; filter?: ReadonlySet<LookKind> | undefined;
  spans?: readonly SessionSpan[] | undefined;
  /** The chapter a paragraph of the final document stands in, or null for a paragraph that is no longer in it. */
  chapterOf?: ((blockId: string) => string | null) | undefined;
  /** The number of the submitted version by the change it ends with. */
  sent?: Submissions | undefined;
};

type Item =
  | { type: "session"; span: SessionSpan | null; number: number }
  | { type: "chapter"; label: string }
  | { type: "change"; g: ChangeGroup; at: number }
  | { type: "submitted"; version: number };
/** The whole words of an entry up to change `last`; an import of many paragraphs is said as the record has it. */
const wordsUpTo = (g: ChangeGroup, last: number, paragraphs: ChangesProps["paragraphs"]): GroupWords => {
  const words = g.kind === "studio" ? null : groupWords(g, last, paragraphs);
  return words === null || (words.removed === "" && words.inserted === "") ? { removed: g.removed, inserted: g.inserted, left: "" } : words;
};
const bare = (g: ChangeGroup): boolean => g.inserted.trim() === "" && g.removed.trim() === "";
const twoLines = (g: ChangeGroup): boolean => (g.annotation?.length ?? 0) > ONE_LINE;
const heightOf = (item: Item): number => (item.type === "session" ? SESSION : item.type === "chapter" ? CHAPTER : item.type === "submitted" ? SENT : (bare(item.g) ? BARE : ROW) + (twoLines(item.g) ? LINE : 0));

/** The rows in order: a session's head, then a chapter's name wherever the writing moved to another chapter. */
function itemsOf(groups: readonly ChangeGroup[], spans: readonly SessionSpan[], chapterOf: ChangesProps["chapterOf"], sent: ChangesProps["sent"]): Item[] {
  const items: Item[] = [];
  const bySession = new Map(spans.map((s) => [s.number, s] as const));
  let session: number | null = null;
  let chapter: string | null = null;
  groups.forEach((g, at) => {
    if (g.session !== session) {
      session = g.session;
      chapter = null;
      if (session !== null) items.push({ type: "session", number: session, span: bySession.get(session) ?? null });
    }
    if (chapterOf !== undefined && g.blockId !== null) {
      const label = chapterOf(g.blockId) ?? km.notInFinal;
      if (label !== chapter) { chapter = label; items.push({ type: "chapter", label }); }
    }
    items.push({ type: "change", g, at });
    for (const [index, version] of sent ?? []) if (index >= g.first && index <= g.last) items.push({ type: "submitted", version });
  });
  return items;
}

export function PanelChanges(props: ChangesProps) {
  const { current, filter, kinds, spans, chapterOf, sent } = props;
  const groups = useMemo(() => (filter === undefined || filter.size === 0 ? props.groups
    : props.groups.filter((g) => filter.has(kinds?.get(g.first) ?? lookOfPin(g)))), [props.groups, kinds, filter]);
  const at = groupIndexAt(groups, current);
  const items = useMemo(() => itemsOf(groups, spans ?? [], chapterOf, sent), [groups, spans, chapterOf, sent]);
  /** Where each row starts, counted with the fixed heights, and the whole height last. */
  const tops = useMemo(() => {
    const out = [0];
    for (const item of items) out.push(out[out.length - 1]! + heightOf(item));
    return out;
  }, [items]);
  const itemAt = useMemo(() => items.findIndex((item) => item.type === "change" && item.at === at), [items, at]);
  const closed = itemAt < 0 ? ROW : heightOf(items[itemAt]!);
  const boxRef = useRef<HTMLDivElement>(null);
  const manual = useRef(false);
  const [scrollTop, setScrollTop] = useState(0);
  const [extra, setExtra] = useState(160);
  const windowed = groups.length > WINDOW_ABOVE;
  // A phone's drawer has no height until it is opened: the list then finds its change as if it were new.
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const box = boxRef.current;
    if (box === null || typeof ResizeObserver === "undefined") return;
    const seen = new ResizeObserver(() => { if (box.clientHeight === 0) manual.current = false; setHeight(box.clientHeight); });
    seen.observe(box);
    return () => seen.disconnect();
  }, []);
  const view = height || boxRef.current?.clientHeight || VIEW_FALLBACK;

  // The paragraph numbers are read when a row is drawn, once each: a window never asks for the whole work.
  const ordinals = useRef(new Map<number, number | null>());
  useEffect(() => { ordinals.current = new Map(); }, [props.ordinalAt]);
  const ordinalOf = (g: ChangeGroup): number | null => {
    if (g.blockId === null) return null;
    if (!ordinals.current.has(g.first)) ordinals.current.set(g.first, props.ordinalAt(g.first, g.blockId));
    return ordinals.current.get(g.first) ?? null;
  };

  // As the numbers: read when a row is drawn, once each. By the entry, not its first change: the list is grouped anew when the
  // submitted versions are read, and an entry with the same first change may then end earlier.
  const wordsOf = useMemo(() => {
    const known = new Map<ChangeGroup, GroupWords>();
    return (g: ChangeGroup): GroupWords => {
      const words = known.get(g) ?? wordsUpTo(g, g.last, props.paragraphs);
      known.set(g, words);
      return words;
    };
  }, [props.paragraphs]);

  const range = useMemo(() => {
    if (!windowed) return { from: 0, to: items.length };
    const adjusted = itemAt >= 0 && scrollTop > tops[itemAt]! + extra ? scrollTop - extra : scrollTop;
    // The last row that starts at or above the top of the view.
    let lo = 0;
    let hi = items.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (tops[mid + 1]! <= adjusted) lo = mid + 1; else hi = mid; }
    const from = Math.max(0, lo - OVERSCAN);
    return { from, to: Math.min(items.length, from + Math.ceil(view / CHAPTER) + OVERSCAN * 2) };
  }, [windowed, items.length, tops, scrollTop, view, itemAt, extra]);

  // The row of the current entry measures itself, so the spacers around the window stay true to the list's height. The
  // browser reports the height after its own layout: reading it here would force one more restyle of the player each step.
  const [card, setCard] = useState<HTMLLIElement | null>(null);
  const cardRef = useRef<HTMLLIElement | null>(null);
  cardRef.current = card;
  const [cardHeight, setCardHeight] = useState(0);
  useEffect(() => {
    if (card === null || typeof ResizeObserver === "undefined") return;
    const seen = new ResizeObserver(() => setCardHeight(card.offsetHeight));
    seen.observe(card);
    return () => seen.disconnect();
  }, [card]);
  useEffect(() => {
    if (windowed && cardHeight > closed && Math.abs(cardHeight - closed - extra) > 2) setExtra(cardHeight - closed);
  }, [windowed, cardHeight, closed, extra]);

  // The list follows the writing by itself, until the reader moves it by hand (a new tab starts it again).
  const placedIn = useRef(0);
  useEffect(() => {
    // In a frame of its own, so the places are read together with the frame's layout and not between two steps of React.
    const place = () => {
      const box = boxRef.current;
      if (box === null || manual.current || itemAt < 0 || box.clientHeight === 0) return;
      const rowAt = windowed ? tops[itemAt]! : (cardRef.current?.offsetTop ?? tops[itemAt]!);
      const end = rowAt + (cardRef.current?.offsetHeight ?? closed + extra);
      // A place found in a box of another height (the window's first layout is taller) is not this box's place: find it again.
      const resized = placedIn.current !== box.clientHeight;
      placedIn.current = box.clientHeight;
      if (resized || rowAt < box.scrollTop + COVERED || end > box.scrollTop + box.clientHeight) box.scrollTop = Math.max(0, rowAt - box.clientHeight * FOLLOW_AT);
    };
    if (typeof requestAnimationFrame !== "function") { place(); return; }
    const frame = requestAnimationFrame(place);
    return () => cancelAnimationFrame(frame);
  }, [itemAt, windowed, tops, closed, extra, height]);

  if (props.groups.length === 0) return <p className={panel.lead}>{pm.noChanges}</p>;

  // The head of the session the window starts in stays in the page, so it keeps standing at the top of the list.
  let head = range.from;
  while (head > 0 && items[head]?.type !== "session") head--;
  const kept = head < range.from && items[head]?.type === "session" ? items[head]! : null;
  const topSpace = tops[range.from]! + (itemAt >= 0 && itemAt < range.from ? extra : 0) - (kept === null ? 0 : SESSION);
  const bottomSpace = tops[items.length]! - tops[range.to]! + (itemAt >= range.to ? extra : 0);
  const rows = items.slice(range.from, range.to);

  const draw = (item: Item, key: string) => {
    if (item.type === "session") return (
      <li key={key} className={panel.sessionHead}>
        <strong>{pm.session(item.number)}</strong>{item.span !== null && <span>{sessionDate(item.span.startedAt)}</span>}
      </li>
    );
    if (item.type === "chapter") return <li key={key} className={panel.chapter}>{item.label}</li>;
    if (item.type === "submitted") return (
      <li key={key} className={`${panel.entry} ${panel.sent}`}>
        <span className={panel.pin}><KindIcon name="send" size={20} /></span>
        <strong>{km.submitted(item.version)}</strong>
      </li>
    );
    const { g } = item;
    const here = item.at === at;
    const look = kinds?.get(g.first) ?? lookOfPin(g);
    const chapter = g.blockId === null ? null : chapterOf?.(g.blockId) ?? null;
    const place = pm.place(chapter, ordinalOf(g));
    const where = [place, ...(g.session === null ? [] : [pm.session(g.session)])].join(", ");
    const title = g.annotation ?? (here ? props.chart?.title : undefined) ?? km.title[look];
    const number = here && current !== null ? String(current) : pm.range(g.first, g.last);
    const removedOnly = g.inserted.trim() === "";
    const phrase = bare(g) ? "" : brief(removedOnly ? wordsOf(g).removed : wordsOf(g).inserted, PHRASE);
    return (
      <li key={key} ref={here ? setCard : undefined} className={`${panel.entry} ${here ? panel.current : `${phrase === "" ? panel.bare : ""} ${twoLines(g) ? panel.twoLines : ""}`}`} data-kind={look} data-tone={look}>
        <span className={panel.pin} aria-hidden="true"><KindIcon name={look} size={20} /></span>
        <div className={panel.entryBody}>
          <button type="button" className={panel.go} aria-current={here ? "step" : undefined}
            aria-description={pm.entryName(title, where, g.first, g.last)}
            onClick={() => props.onJump(g.first)}>
            <span className={panel.ename}><strong>{title}</strong>{" "}<small className={here ? undefined : panel.quiet}>{chapter === null ? where : place}</small></span>{" "}
            <span className={panel.number}>{number}</span>
          </button>
          {here && current !== null ? <Detail {...props} g={g} n={current} />
            : phrase !== "" && <p className={panel.preview}>{removedOnly ? <del>{phrase}</del> : phrase}</p>}
        </div>
      </li>
    );
  };

  return (
    <div ref={boxRef} className={panel.listBox} role="region" aria-label={pm.listLabel} tabIndex={0}
      onScroll={(e) => { if (windowed) setScrollTop(e.currentTarget.scrollTop); }}
      onWheel={() => { manual.current = true; }} onTouchMove={() => { manual.current = true; }}>
      {filter !== undefined && filter.size > 0 && at < 0 && current !== null && <p className={panel.lead}>{km.filterEmpty}</p>}
      <ol className={panel.entries}>
        {kept !== null && draw(kept, "kept")}
        {topSpace > 0 && <li aria-hidden="true" style={{ height: topSpace }} />}
        {rows.map((item, i) => draw(item, item.type === "change" ? `c${item.g.first}` : `${item.type}${range.from + i}`))}
        {bottomSpace > 0 && <li aria-hidden="true" style={{ height: bottomSpace }} />}
      </ol>
    </div>
  );
}

function Detail({ g, n, paragraphs, inserted, chart, cell, formulas, peek, onPeek, onRepeat }: ChangesProps & { g: ChangeGroup; n: number }) {
  // A typed or taken out word grows as the replay goes through its keys.
  const words = useMemo(() => wordsUpTo(g, n, paragraphs), [g, n, paragraphs]);
  const removed = words.removed.trim();
  const left = words.left.trim();
  return (
    <div className={panel.detail}>
      {chart && <span>{chart.detail}</span>}
      {inserted?.map(({ name, value }, i) => (
        <div className={panel.insert} key={i}>{name !== "" && <span>{name}</span>}<span className={panel.fragment}>{name === im.tex ? <code>{brief(value, LONG)}</code> : brief(value, LONG)}</span></div>
      ))}
      {cell && <CellDetails key={n} change={cell} />}
      {formulas && <FormulaDetails key={n} change={formulas} />}
      {removed !== "" && <div className={`${panel.diff} ${panel.minus}`}><span aria-hidden="true">{pm.removedMark}</span><del>{brief(removed, LONG)}</del></div>}
      {g.kind === "type" && <div className={panel.diff}><span aria-hidden="true">{pm.insertedMark}</span><span className={panel.fragment}>{lastWords(words.inserted, LONG)}</span></div>}
      {(g.kind === "studio" || g.kind === "paste" || g.kind === "replace") && words.inserted.trim() !== "" && (
        <div className={panel.diff}><span aria-hidden="true">{pm.insertedMark}</span><ins className={panel.fragment}>{brief(words.inserted, LONG)}</ins></div>
      )}
      {removed !== "" && left !== "" && <div className={panel.diff}><span aria-hidden="true">{pm.insertedMark}</span><span className={panel.fragment}>{brief(left, LONG)}</span></div>}
      <div className={panel.actions}>
        <button type="button" className={panel.small} aria-pressed={peek} aria-label={peek ? pm.afterLabel : pm.beforeLabel} onClick={() => onPeek(!peek)}>
          <KindIcon name="compare" />{peek ? pm.after : pm.before}
        </button>
        <button type="button" className={panel.small} aria-label={pm.repeatLabel} onClick={() => onRepeat(g)}><KindIcon name="again" />{pm.repeat}</button>
      </div>
    </div>
  );
}
