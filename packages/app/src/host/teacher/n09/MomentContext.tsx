import { Fragment, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ChangeRow } from "./ChangeRow";
import { momentMessages as m } from "./moment.messages.hr";
import { momentWindow, recordGaps, WINDOW_SIZES, type MomentRow } from "./moment-window";
import { excerpt, groupIndexAt, type ChangeGroup } from "./panel-model";
import type { Histories } from "./video";
import css from "./Explore.module.css";

/** The changes around the chosen one, from the whole record: the filters of the list never narrow them. */
export function MomentContext({ groups, histories, step, title, onPick }: {
  groups: readonly ChangeGroup[]; histories: Histories; step: number;
  title: (group: ChangeGroup) => string; onPick: (index: number) => void;
}) {
  const [level, setLevel] = useState(0);
  const gaps = useMemo(() => recordGaps(histories), [histories]);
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
  // The session is named above, so a row names only another one.
  const here = groups[groupIndexAt(groups, step)]?.session;
  const whole = around.atStart && around.atEnd;
  const canWiden = !whole && level < WINDOW_SIZES.length - 1;
  const row = (item: MomentRow) => item.entry === "gap"
    ? <li key={`gap-${item.after}`}>{m.gap(item.after)}</li>
    : <li key={item.group.first}><button type="button" onClick={() => { picked.current = true; onPick(item.group.last); }}>
      <ChangeRow group={item.group} title={title(item.group)} session={item.group.session === here ? null : item.group.session}>
        {excerpt(item.group.inserted || item.group.removed, 74)}
      </ChangeRow>
    </button></li>;
  return <Fragment>
    <h4 className={css.aroundTitle} id="rp-around-title">{m.title}</h4>
    <ol className={css.around} aria-labelledby="rp-around-title">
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
