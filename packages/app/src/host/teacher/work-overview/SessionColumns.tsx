"use client";

// NASTANAK-PREGLED (Daniel 24. 12. 2026.): "Kako je rad nastao" at a glance. A column is a session, its parts are the kinds of
// "Tijek pisanja" in the same colours and with the same icons; what was taken out hangs below the line. A mark above a column
// says in words what else happened in it. A chosen column gives its figures. Facts, never a verdict (D-317).
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { KindIcon, type KindIconName } from "../n09/KindIcon";
import { sizeOf, type Column } from "./columns";
import type { GroupUnit } from "../../shared/session-groups/groups";
import { overviewMessages as m } from "./messages.hr";
import { MIX_KINDS, type MixKind } from "./session-mix";
import styles from "./columns.module.css";
import { EventIcon } from "./EventIcon";
import kinds from "./kinds.module.css";

const ICON: Record<MixKind, KindIconName> = { type: "type", replace: "replace", suggestion: "suggestion", paste: "paste", other: "add" };

const nf = new Intl.NumberFormat("hr-HR");

export default function SessionColumns({ columns, by, chosen, current = null, onChoose, length, unit = "session", total = columns.length, under, band = false, picked = null, onPick, children }: {
  columns: readonly Column[]; by: "words" | "minutes"; chosen: number | null; onChoose: (index: number | null) => void;
  length: (minutes: number) => string;
  /** The period of what is shown beside the chart, marked where the columns are periods. */
  current?: number | null;
  /** What one column is; a period opens its sessions instead of being chosen. */
  unit?: GroupUnit;
  /** The sessions of the whole work, when only some of them are drawn. */
  total?: number;
  /** Rows under the columns, on the same places (the chapters of the replay); they share the chart's scroll. */
  under?: ReactNode;
  /** "Kako je rad nastao" as in the replay: the number of a session stands on a band, with the mix of its kinds under it. */
  band?: boolean;
  /** 3-R12: the columns of the chosen period, first and last; without `onPick` no period can be chosen here. */
  picked?: readonly [number, number] | null; onPick?: (first: number, last: number) => void;
  /** The figures of the chosen session. */
  children?: ReactNode;
}) {
  const n = columns.length;
  const open = chosen === null ? null : columns.find((c) => c.index === chosen) ?? null;
  const shown = MIX_KINDS.filter((kind) => columns.some((c) => c.parts?.some((p) => p.kind === kind)));
  const removed = columns.some((c) => c.removed > 0);
  const label = (c: Column) => [
    ...(unit === "session" ? [m.column(Number(c.number), total)] : [c.label, c.sessions === 0 ? m.noSessions : m.sessionsOfPeriod(c.sessions, c.number)]),
    // What is written on the column stands in its name as it is read there: the marks, then the day (WCAG 2.5.3).
    ...(unit === "session" ? [[c.events.map((e) => m.events[e]).join(", "), c.day].filter(Boolean).join(" ")] : c.events.map((e, i) => m.times(m.events[e], c.counts[i]!))),
    ...(c.sessions === 0 ? [] : [length(c.minutes)]),
    ...(c.pause === undefined ? [] : [m.pause(c.pause)]),
    ...(c.parts ?? []).map((p) => `${m.kind[p.kind]} ${p.words}`),
    ...(c.parts === null && c.words !== null && c.sessions > 0 ? [m.words(c.words)] : []),
    ...(c.removed > 0 ? [`${m.removed} ${c.removed}`] : []),
  ].join(", ");
  // Marks of sessions side by side have no room for their words; the legend names every icon.
  const marked = (place: number) => (columns[place]?.events.length ?? 0) > 0;
  const size = (c: Column) => (by === "minutes" ? length(c.minutes) : nf.format(sizeOf(c, by)));
  const many = (c: Column) => unit !== "session" && c.events.length > 1;
  const once = (c: Column) => c.events.map((e, i) => m.times(m.events[e], unit === "session" ? 1 : c.counts[i]!)).join(", ");
  const events = (["paste", "import", "assistant", "restore", "review", "submitted"] as const).filter((e) => !(shown as readonly string[]).includes(e) && columns.some((c) => c.events.includes(e)));
  // A date under every column while they fit, then under every few: `wide` on a desktop, `narrow` on a phone.
  const every = (fit: number) => Math.max(1, Math.ceil(n / fit));
  // In a chart that scrolls, the session asked for by its number comes into sight.
  const strip = useRef<HTMLDivElement>(null);
  const place = open?.index;
  // Two presses (a tap, a click or Enter) choose a period; a mouse may also be drawn across the columns.
  const [picking, setPicking] = useState<{ readonly first: number | null } | null>(null);
  const dragged = useRef<number | null>(null);
  const pick = (a: number, b: number) => { setPicking(null); onPick?.(Math.min(a, b), Math.max(a, b)); };
  const press = (c: Column) => {
    if (picking === null) onChoose(c === open ? null : c.index);
    else if (picking.first === null) setPicking({ first: c.index });
    else pick(picking.first, c.index);
  };
  useEffect(() => {
    const box = strip.current, column = place === undefined ? null : box?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box && column && (column.offsetLeft < box.scrollLeft || column.offsetLeft + column.offsetWidth > box.scrollLeft + box.clientWidth)) box.scrollLeft = column.offsetLeft - box.clientWidth / 2;
  }, [place]);
  return (
    <div className={`${styles.columns} ${kinds.kinds}`} data-chosen={open !== null || undefined} data-under={under === undefined ? undefined : ""} data-band={band || undefined}>
      {onPick !== undefined && n > 1 && (
        <div className={styles.pick}>
          <button type="button" className="btn secondary" onClick={() => setPicking(picking === null ? { first: null } : null)}>{picking === null ? m.pickPeriod : m.pickCancel}</button>
          <p className={styles.hint} aria-live="polite">{picking === null ? "" : picking.first === null ? m.pickFirst : m.pickLast}</p>
        </div>
      )}
      <div ref={strip} className={styles.scroll} role="group" aria-label={unit === "session" ? m.chart : m.chartGroup[unit]} tabIndex={n > 40 ? 0 : undefined}>
        <div className={styles.chart} style={{ "--n": n } as CSSProperties} data-density={n > 24 ? "high" : n > 11 ? "mid" : undefined} data-unit={unit}>
          {columns.map((c, i) => (
            <button key={c.index} type="button" className={styles.column} disabled={c.sessions === 0} aria-pressed={picking !== null ? picking.first === c.index : unit === "session" ? c === open : undefined} aria-haspopup={unit === "session" ? undefined : "dialog"}
              data-current={c.index === current || undefined} aria-current={c.index === current ? "true" : undefined} data-pause={c.pause}
              data-out={(picked !== null && (c.index < picked[0] || c.index > picked[1])) || undefined}
              onPointerDown={onPick === undefined ? undefined : (e) => { dragged.current = e.pointerType === "mouse" && e.button === 0 ? c.index : null; }}
              onPointerUp={onPick === undefined ? undefined : () => { const from = dragged.current; dragged.current = null; if (from !== null && from !== c.index) pick(from, c.index); }}
              onClick={() => press(c)}>
              <span className="visually-hidden">{label(c)}</span>
              <span className={styles.up} aria-hidden="true">
                {c.events.length > 0 && (
                  <span className={styles.mark} data-kind={c.events.length === 1 ? c.events[0] : undefined}
                    data-close={unit !== "session" || marked(i - 1) || marked(i + 1) || undefined} title={once(c)}
                    data-count={many(c) || (unit !== "session" && c.counts[0]! > 1) ? c.counts.reduce((sum, x) => sum + x, 0) : undefined}>
                    {!many(c) && c.events.map((e) => <EventIcon key={e} kind={e} />)}
                    {unit === "session" && c.events.length === 1 && <span>{m.events[c.events[0]!]}</span>}
                  </span>
                )}
                {c.cut && <span className={styles.size} data-size={size(c)} title={m.cut} />}
                <span className={styles.stack} data-cut={c.cut || undefined} data-none={c.sessions === 0 || undefined} style={{ "--h": `${c.height}%` } as CSSProperties}>
                  {c.parts === null ? <i data-kind="plain" /> : c.parts.map((p) => <i key={p.kind} data-kind={p.kind} style={{ flexGrow: p.words }} />)}
                </span>
              </span>
              {band && <span className={styles.mix} aria-hidden="true">{c.parts?.map((p) => <i key={p.kind} data-kind={p.kind} style={{ flexGrow: p.words }} />)}</span>}
              <span className={styles.down}>{c.removed > 0 && <i data-kind="removed" style={{ "--h": `${Math.max(12, c.depth)}%` } as CSSProperties} />}</span>
              {/* The number is drawn by the style sheet: the name of the column already says "Sesija 4 od 11". */}
              <span className={styles.number} aria-hidden="true" data-number={c.number} data-wide={(unit === "session" ? n < 100 : i % every(14) === 0) || undefined} data-narrow={(unit === "session" ? n < 100 : i % every(5) === 0) || undefined} />
              <span className={styles.day} aria-hidden="true" data-wide={i % every(14) === 0 || undefined} data-narrow={i % every(5) === 0 || undefined}>{c.day}</span>
            </button>
          ))}
        </div>
        {under}
      </div>
      <div className={styles.foot}>
        <div aria-live="polite">{open === null ? <p className={styles.hint}>{by === "minutes" ? `${m.heightMinutes} ` : ""}{unit === "session" ? m.choose : m.chooseGroup[unit]}</p> : children}</div>
        {(shown.length > 0 || removed || events.length > 0) && (
          <ul className={styles.legend}>
            {shown.map((kind) => {
              const words = open?.parts?.find((p) => p.kind === kind)?.words ?? 0;
              if (open !== null && words === 0) return null;
              return (
                <li key={kind} data-kind={kind} title={kind === "other" ? m.otherTitle : undefined}>
                  <KindIcon name={ICON[kind]} />{m.kind[kind]}{open !== null && <b>+{words}</b>}
                </li>
              );
            })}
            {removed && open?.removed !== 0 && <li data-kind="removed"><KindIcon name="delete" />{m.removed}{open !== null && <b>−{open.removed}</b>}</li>}
            {events.filter((e) => open === null || open.events.includes(e)).map((e) => (
              <li key={e} data-kind={e}><EventIcon kind={e} /><span>{m.events[e]}{e === "restore" && by === "words" && <small>, {m.restoredWords}</small>}</span></li>
            ))}
            {columns.some((c) => c.pause !== undefined) && <li><span className={styles.pauseSign} aria-hidden="true">12 d</span>{m.pauseLegend}</li>}
            {columns.some(many) && <li><span className={styles.several} aria-hidden="true">3</span>{m.several}</li>}
          </ul>
        )}
      </div>
    </div>
  );
}
