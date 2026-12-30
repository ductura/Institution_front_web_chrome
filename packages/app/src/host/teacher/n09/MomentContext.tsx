import { type ReactNode, Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { momentMessages as m } from "./moment.messages.hr";
import { n09Messages } from "./messages.hr";
import { reportsOf } from "./narrowing";
import { momentLimits, momentWindow, recordGaps, WINDOW_SIZES, type MomentRow } from "./moment-window";
import { excerpt, type ChangeGroup } from "./panel-model";
import { panelMessages as pm } from "./panel.messages.hr";
import css from "./Explore.module.css";

/** The changes around the chosen one, from the whole record: the filters of the list never narrow them. */
export function MomentContext({ changes, groups, boundaries, step, title, evidence, onPick }: {
  changes: Parameters<typeof reportsOf>[0];
  groups: readonly ChangeGroup[]; boundaries: readonly { beforeIndex: number }[]; step: number;
  evidence: (group: ChangeGroup) => ReactNode;
  title: (group: ChangeGroup) => string; onPick: (index: number) => void;
}) {
  const [level, setLevel] = useState(0);
  const reports = useMemo(() => reportsOf(changes), [changes]);
  const gaps = useMemo(() => recordGaps(boundaries), [boundaries]);
  const around = useMemo(() => momentWindow(groups, gaps, step, WINDOW_SIZES[level]!), [groups, gaps, step, level]);
  // The chosen row becomes the moment itself, so the focus goes there instead of getting lost with its button.
  const moment = useRef<HTMLLIElement>(null);
  const picked = useRef(false);
  useLayoutEffect(() => {
    if (!picked.current) return;
    picked.current = false;
    moment.current?.focus();
  }, [step]);
  if (!around) return null;
  const limits = momentLimits(around, step, changes, reports);
  const reportedHere = limits.reports.some(r => r.before <= step && step <= r.last);
  const whole = around.atStart && around.atEnd;
  const canWiden = !whole && level < WINDOW_SIZES.length - 1;
  const row = (item: MomentRow) => item.entry === "gap"
    ? <li key={`gap-${item.after}`}>{m.gap(item.after)}. {n09Messages.gapCause}</li>
    : <li key={item.group.first}><button type="button" onClick={() => { picked.current = true; onPick(item.group.last); }}>
      <span>{item.group.session !== null && pm.session(item.group.session)} <small>{pm.range(item.group.first, item.group.last)}</small></span>
      <strong>{title(item.group)}</strong> <span>{excerpt(item.group.inserted || item.group.removed, 74)}</span>
      {evidence(item.group)}
    </button></li>;
  return <Fragment>
    <h4 className={css.aroundTitle} id="rp-around-title">{m.title}</h4>
    <p id="rp-around-note">
      {m.scope}
      {limits.reports.length > 0 && <> {m.reported(limits.reports.map(r => r.before))}</>}
      {(limits.gap || limits.reports.length > 0) && <> {m.interrupted}</>}
      {!limits.following && <> {reportedHere ? m.reportedHere : m.noContinuation}</>}
    </p>
    <ol className={css.around} aria-labelledby="rp-around-title" aria-describedby="rp-around-note">
      {around.atStart && <li>{m.start}</li>}
      {around.before.map(row)}
      <li ref={moment} tabIndex={-1} aria-current="true"><strong>{m.current}, {step}</strong></li>
      {around.after.map(row)}
      {around.atEnd && <li>{m.end}</li>}
    </ol>
    {(canWiden || level > 0) && <button type="button" className={css.widen}
      onClick={() => setLevel(canWiden ? level + 1 : 0)}>{canWiden ? m.widen : m.narrow}</button>}
  </Fragment>;
}
