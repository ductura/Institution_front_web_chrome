"use client";

// NASTANAK-PREGLED (Daniel 24. 12. 2026.): "Kako je rad nastao" at a glance. A column is a session, its parts are the kinds of
// "Tijek pisanja" in the same colours and with the same icons; what was taken out hangs below the line. A mark above a column
// says in words what else happened in it. A chosen column gives its figures. Facts, never a verdict (D-317).
import { type CSSProperties, type ReactNode } from "react";

import { KindIcon, type KindIconName } from "../n09/KindIcon";
import type { Column, EventKind } from "./columns";
import { overviewMessages as m } from "./messages.hr";
import { MIX_KINDS, type MixKind } from "./session-mix";
import styles from "./columns.module.css";

const ICON: Record<MixKind, KindIconName> = { type: "type", replace: "replace", suggestion: "suggestion", paste: "paste", other: "add" };

function EventIcon({ kind }: { kind: EventKind }) {
  if (kind === "paste" || kind === "restore") return <KindIcon name={kind} size={16} />;
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width={16} height={16} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={kind === "import" ? "M12 3v12M7 10l5 5 5-5M5 21h14" : "M12 3l2 6.5 6.5 2.5-6.5 2.5L12 21l-2-6.5L3.5 12 10 9.5z"} />
    </svg>
  );
}

export default function SessionColumns({ columns, by, chosen, onChoose, length, children }: {
  columns: readonly Column[]; by: "words" | "minutes"; chosen: number | null; onChoose: (index: number | null) => void;
  length: (minutes: number) => string;
  /** The figures of the chosen session. */
  children?: ReactNode;
}) {
  const n = columns.length;
  const open = chosen === null ? null : columns[chosen] ?? null;
  const shown = MIX_KINDS.filter((kind) => columns.some((c) => c.parts?.some((p) => p.kind === kind)));
  const removed = columns.some((c) => c.removed > 0);
  const label = (c: Column) => [
    m.column(c.row.index + 1, n),
    // What is written on the column stands in its name as it is read there: the marks, then the day (WCAG 2.5.3).
    [c.events.map((e) => m.events[e]).join(", "), c.row.day].filter(Boolean).join(" "),
    length(c.row.minutes),
    ...(c.parts ?? []).map((p) => `${m.kind[p.kind]} ${p.words}`),
    ...(c.parts === null && c.row.words !== null ? [m.words(c.row.words)] : []),
    ...(c.removed > 0 ? [`${m.removed} ${c.removed}`] : []),
  ].join(", ");
  // Marks of sessions side by side have no room for their words; the legend names every icon.
  const marked = (index: number) => (columns[index]?.events.length ?? 0) > 0;
  const events = (["paste", "import", "assistant", "restore"] as const).filter((e) => !(shown as readonly string[]).includes(e) && columns.some((c) => c.events.includes(e)));
  // A date under every column while they fit, then under every few: `wide` on a desktop, `narrow` on a phone.
  const every = (fit: number) => Math.max(1, Math.ceil(n / fit));
  return (
    <div className={styles.columns} data-chosen={open !== null || undefined}>
      <div className={styles.scroll} role="group" aria-label={m.chart} tabIndex={n > 40 ? 0 : undefined}>
        <div className={styles.chart} style={{ "--n": n } as CSSProperties} data-density={n > 24 ? "high" : n > 11 ? "mid" : undefined}>
          {columns.map((c) => (
            <button key={c.row.index} type="button" className={styles.column} aria-pressed={c === open} onClick={() => onChoose(c === open ? null : c.row.index)}>
              <span className="visually-hidden">{label(c)}</span>
              <span className={styles.up} aria-hidden="true">
                {c.events.length > 0 && (
                  <span className={styles.mark} data-kind={c.events.length === 1 ? c.events[0] : undefined}
                    data-close={marked(c.row.index - 1) || marked(c.row.index + 1) || undefined} title={c.events.map((e) => m.events[e]).join(", ")}>
                    {c.events.map((e) => <EventIcon key={e} kind={e} />)}
                    {c.events.length === 1 && <span>{m.events[c.events[0]!]}</span>}
                  </span>
                )}
                <span className={styles.stack} style={{ "--h": `${c.height}%` } as CSSProperties}>
                  {c.parts === null ? <i data-kind="plain" /> : c.parts.map((p) => <i key={p.kind} data-kind={p.kind} style={{ flexGrow: p.words }} />)}
                </span>
              </span>
              <span className={styles.down}>{c.removed > 0 && <i data-kind="removed" style={{ "--h": `${Math.max(12, c.depth)}%` } as CSSProperties} />}</span>
              <span className={styles.day} aria-hidden="true" data-wide={c.row.index % every(14) === 0 || undefined} data-narrow={c.row.index % every(5) === 0 || undefined}>{c.row.day}</span>
            </button>
          ))}
        </div>
      </div>
      <div className={styles.foot}>
        <div aria-live="polite">{open === null ? <p className={styles.hint}>{by === "minutes" ? `${m.heightMinutes} ${m.choose}` : m.choose}</p> : children}</div>
        {(shown.length > 0 || removed || events.length > 0) && (
          <ul className={styles.legend}>
            {shown.map((kind) => {
              const words = open?.parts?.find((p) => p.kind === kind)?.words ?? 0;
              return (
                <li key={kind} data-kind={kind} data-none={open !== null && words === 0 ? true : undefined} title={kind === "other" ? m.otherTitle : undefined}>
                  <KindIcon name={ICON[kind]} />{m.kind[kind]}{open !== null && <b>+{words}</b>}
                </li>
              );
            })}
            {removed && <li data-kind="removed" data-none={open?.removed === 0 ? true : undefined}><KindIcon name="delete" />{m.removed}{open !== null && <b>−{open.removed}</b>}</li>}
            {events.map((e) => <li key={e} data-kind={e} data-none={open !== null && !open.events.includes(e) ? true : undefined}><EventIcon kind={e} />{m.events[e]}</li>)}
          </ul>
        )}
      </div>
    </div>
  );
}
