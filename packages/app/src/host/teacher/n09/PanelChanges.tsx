"use client";

// REP-3: the "Promjene" tab of the right panel. A list of grouped changes with a pin for each kind, the one the replay stands
// in opened as a card with its difference and its two actions. A long list is windowed: only the rows in view are drawn.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { PanelIcon, type PanelIconName } from "./panel-icons";
import { excerpt, groupIndexAt, insertedUpTo, lastChars, type ChangeGroup, type PinKind } from "./panel-model";
import { panelMessages as pm } from "./panel.messages.hr";
import panel from "./Panel.module.css";

/** Up to this many groups the whole list is drawn; above it only the window. */
export const WINDOW_ABOVE = 80;
const ROW = 64;
const OVERSCAN = 8;
const VIEW_FALLBACK = 600;
const PHRASE = 62;
const LONG = 240;

const TITLE: Record<PinKind, string> = { type: pm.kindType, studio: pm.kindStudio, paste: pm.kindPaste, delete: pm.kindDelete, replace: pm.kindReplace, format: pm.kindFormat };
const ICON: Record<PinKind, PanelIconName> = { type: "type", studio: "paste", paste: "paste", delete: "delete", replace: "replace", format: "format" };
/** The one name of a group, for the list, the search, the card and its facts. Only the editor's own source is called typing. */
export const groupTitle = (g: Pick<ChangeGroup, "kind" | "annotation" | "untyped">): string => g.annotation ?? (g.untyped ? pm.kindAdded : TITLE[g.kind]);
const marked = (kind: PinKind): boolean => kind === "paste" || kind === "delete" || kind === "replace";

export type ChangesProps = {
  groups: readonly ChangeGroup[];
  texts: ReadonlyMap<number, { removed: string; inserted: string }>;
  /** The change the replay stands on, or null before the first one. */
  current: number | null;
  ordinalAt: (index: number, blockId: string) => number | null;
  peek: boolean;
  onPeek: (on: boolean) => void;
  onJump: (index: number) => void;
  onRepeat: (group: ChangeGroup) => void;
};

export function PanelChanges(props: ChangesProps) {
  const { groups, current } = props;
  const at = groupIndexAt(groups, current);
  const boxRef = useRef<HTMLDivElement>(null);
  const manual = useRef(false);
  const [scrollTop, setScrollTop] = useState(0);
  const [extra, setExtra] = useState(160);
  const windowed = groups.length > WINDOW_ABOVE;
  const view = boxRef.current?.clientHeight || VIEW_FALLBACK;

  // The paragraph numbers are read when a row is drawn, once each: a window never asks for the whole work.
  const ordinals = useRef(new Map<number, number | null>());
  useEffect(() => { ordinals.current = new Map(); }, [props.ordinalAt]);
  const ordinalOf = (g: ChangeGroup): number | null => {
    if (g.blockId === null) return null;
    if (!ordinals.current.has(g.first)) ordinals.current.set(g.first, props.ordinalAt(g.first, g.blockId));
    return ordinals.current.get(g.first) ?? null;
  };

  const range = useMemo(() => {
    if (!windowed) return { from: 0, to: groups.length };
    const adjusted = at >= 0 && scrollTop > at * ROW + extra ? scrollTop - extra : scrollTop;
    const from = Math.max(0, Math.floor(adjusted / ROW) - OVERSCAN);
    return { from, to: Math.min(groups.length, from + Math.ceil(view / ROW) + OVERSCAN * 2) };
  }, [windowed, groups.length, scrollTop, view, at, extra]);

  // The card of the current entry measures itself, so the spacers around the window stay true to the list's height.
  const cardRef = useRef<HTMLLIElement>(null);
  useLayoutEffect(() => {
    const h = cardRef.current?.offsetHeight ?? 0;
    if (windowed && h > ROW && Math.abs(h - ROW - extra) > 2) setExtra(h - ROW);
  });

  // The list follows the writing by itself, until the reader moves it by hand (a new tab starts it again).
  useEffect(() => {
    const box = boxRef.current;
    if (box === null || manual.current || at < 0 || box.clientHeight === 0) return;
    const rowAt = windowed ? at * ROW : (cardRef.current?.offsetTop ?? at * ROW);
    box.scrollTop = Math.max(0, rowAt - (box.clientHeight - ROW) / 2);
  }, [at, windowed]);

  if (groups.length === 0) return <p className={panel.lead}>{pm.noChanges}</p>;

  const topSpace = range.from * ROW + (at >= 0 && at < range.from ? extra : 0);
  const bottomSpace = (groups.length - range.to) * ROW + (at >= range.to ? extra : 0);
  const rows = groups.slice(range.from, range.to);

  return (
    <div ref={boxRef} className={panel.listBox} role="region" aria-label={pm.listLabel} tabIndex={0}
      onScroll={(e) => { if (windowed) setScrollTop(e.currentTarget.scrollTop); }}
      onWheel={() => { manual.current = true; }} onTouchMove={() => { manual.current = true; }}>
      {topSpace > 0 && <div aria-hidden="true" style={{ height: topSpace }} />}
      <ol className={panel.entries}>
        {rows.map((g, i) => {
          const here = range.from + i === at;
          const where = [pm.paragraph(ordinalOf(g)), ...(g.session === null ? [] : [pm.session(g.session)])].join(", ");
          const title = groupTitle(g);
          const number = here && current !== null ? String(current) : pm.range(g.first, g.last);
          return (
            <li key={g.first} ref={here ? cardRef : undefined} className={`${panel.entry} ${here ? panel.current : ""}`} data-kind={g.kind}>
              <span className={panel.pin} aria-hidden="true"><PanelIcon name={ICON[g.kind]} /></span>
              <div className={panel.entryBody}>
                <button type="button" className={panel.go} aria-current={here ? "step" : undefined}
                  aria-description={pm.entryName(title, where, g.first, g.last)}
                  onClick={() => props.onJump(g.first)}>
                  <span className={panel.ename}><strong>{title}</strong>{" "}<small>{where}</small></span>{" "}
                  <span className={panel.number}>{number}</span>
                </button>
                {here && current !== null && <Detail g={g} n={current} {...props} />}
              </div>
            </li>
          );
        })}
      </ol>
      {bottomSpace > 0 && <div aria-hidden="true" style={{ height: bottomSpace }} />}
    </div>
  );
}

function Detail({ g, n, texts, peek, onPeek, onRepeat }: ChangesProps & { g: ChangeGroup; n: number }) {
  const removed = g.removed.trim();
  const long = (text: string) => (Array.from(text).length > 45 ? panel.long : "");
  return (
    <div className={panel.detail}>
      {removed !== "" && <div className={`${panel.diff} ${panel.minus}`}><span aria-hidden="true">{pm.removedMark}</span><del>{excerpt(removed, LONG)}</del></div>}
      {g.kind === "type" && <div className={panel.diff}><span aria-hidden="true">{pm.insertedMark}</span><span className={panel.fragment}>{lastChars(insertedUpTo(g, n, texts), PHRASE)}</span></div>}
      {(g.kind === "studio" || g.kind === "paste" || g.kind === "replace") && g.inserted.trim() !== "" && (
        <div className={`${panel.diff} ${long(g.inserted)}`}><span aria-hidden="true">{pm.insertedMark}</span><ins>{excerpt(g.inserted, LONG)}</ins></div>
      )}
      <div className={panel.actions}>
        {(g.annotation !== undefined || marked(g.kind)) && (
          <button type="button" className={panel.small} aria-pressed={peek} aria-label={peek ? pm.afterLabel : pm.beforeLabel} onClick={() => onPeek(!peek)}>
            <PanelIcon name="compare" />{peek ? pm.after : pm.before}
          </button>
        )}
        <button type="button" className={panel.small} aria-label={pm.repeatLabel} onClick={() => onRepeat(g)}><PanelIcon name="again" />{pm.repeat}</button>
      </div>
    </div>
  );
}
