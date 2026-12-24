"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { HIDDEN_TIME } from "@/client/hidden-time";
import type { ProcessSummaryV1 } from "@/client/process-summary";
import { workFrameMessages as t } from "../teacher/n06/messages.hr";
import { Icon } from "../teacher/n06/StudioIcons";
import { sessionRows, totals } from "../teacher/n06/timeline-model";
import { duration } from "../teacher/n10/model";
import { replayLink } from "../shared/replay-entry/entry";
import { useRegion } from "../settings/region/use-region";
import s from "./overview.module.css";
import replay from "./replay.module.css";

type Props = {
  revision: number;
  /** null while the server withholds the time. */
  submittedAt: string | null;
  sessions?: ProcessSummaryV1["sessions"]["items"];
  replayHref: string;
  role: "student" | "teacher";
  heading?: ReactNode;
  children: ReactNode;
};

/** Keep the actual paper, comments and submission actions mounted. This is only navigation and a reading of existing data. */
export default function SubmittedOverview({ revision, submittedAt, sessions, role, replayHref, heading, children }: Props) {
  const region = useRegion("hr");
  const gradient = useId();
  const toolsId = useId();
  const [expanded, setExpanded] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const picker = useRef<HTMLSelectElement>(null);
  // A document-level summary can already include work from the next round.
  const rows = useMemo(() => {
    if (submittedAt === null) return [];
    const cutoff = Date.parse(submittedAt);
    if (!sessions?.every(item => Date.parse(item.to) <= cutoff)) return [];
    return sessionRows(sessions, []);
  }, [sessions, submittedAt]);
  const sum = totals(rows);
  const [chosen, choose] = useState<string | null>(null);
  const current = rows.find(row => row.from === chosen) ?? rows.at(-1);
  const previous = current && rows[current.index - 1];
  const next = current && rows[current.index + 1];
  const origin = role === "student" ? "receipt" : "submitted";
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || !rows.length) return;
    restored.current = true;
    const requested = new URLSearchParams(location.search).get("sesija");
    if (requested && rows.some(row => row.from === requested)) {
      choose(requested);
      picker.current?.focus();
    }
  }, [rows]);

  let elapsed = 0;
  const points = rows.map((row, i) => {
    elapsed += row.minutes;
    return { x: rows.length === 1 ? 50 : 100 * i / (rows.length - 1), y: 100 - 100 * elapsed / (sum?.minutes || 1) };
  });
  const path = points.map(({ x, y }, i) => {
    const prev = points[i - 1];
    if (!prev) return `M${x},${y}`;
    const mid = (prev.x + x) / 2;
    return `C${mid},${prev.y} ${mid},${y} ${x},${y}`;
  }).join(" ");

  const play = (
    <a className={replay.play} href={replayLink(replayHref, origin, { kind: "step", index: 0 }) + "&predano=" + revision}>
      <Icon name="play" /><span>Reprodukcija<span className={s.qualifier}> predane verzije</span></span>
    </a>
  );
  const tools = (
    <nav id={toolsId} className={s.tools} aria-label="Alati predanog rada" hidden={role === "student" && !expanded}>
      <a href={replayLink(replayHref, origin)}>{t.linkReplay} aktualnog rada</a>
      {children}
    </nav>
  );

  return (
    <section className={s.overview} aria-label="Pregled predanog rada" data-role-view={role}>
      {heading}
      <div className={role === "student" ? replay.strip + " " + s.compact : replay.strip}
        onKeyDown={event => {
          if (event.key === "Escape" && expanded) {
            setExpanded(false);
            toggle.current?.focus();
          }
        }}>
        <div><strong className={replay.version}><Icon name="check" size={16} />Predana verzija V{revision}</strong>
          {submittedAt === null ? <span>{HIDDEN_TIME}</span> : <time dateTime={submittedAt}>{region.dateTime(submittedAt)}</time>}
        </div>
        {role === "student" ? <>
          <div className={s.actions}>
            {play}
            <button type="button" ref={toggle} aria-expanded={expanded} aria-controls={toolsId}
              onClick={() => setExpanded(!expanded)}>
              Više<Icon name={expanded ? "up" : "down"} size={16} />
            </button>
          </div>
          {tools}
        </> : play}
      </div>
      {sum && current && <>
        <h3>{t.timeline}</h3>
        <dl className={s.stats}>
          <div><dt>{t.statWriting}</dt><dd>{duration(sum.minutes)}</dd></div>
          <div><dt>{t.statSessions(rows.length)}</dt><dd>{rows.length}</dd></div>
          <div><dt>{t.statDays(sum.days)}</dt><dd>{sum.days}</dd></div>
        </dl>
        {rows.length > 1 && <figure className={s.figure}>
          <div className={s.plot}>
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <defs><linearGradient id={gradient} x2="0" y2="1">
                <stop stopColor="currentColor" stopOpacity=".25" /><stop offset="1" stopColor="currentColor" stopOpacity="0" />
              </linearGradient></defs>
              <path d={path + " V100 H0 Z"} fill={`url(#${gradient})`} />
              <path d={path} fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </svg>
            {points.map(({ x, y }, i) => (points.length <= 6) &&
              <button key={i} type="button" className={s.point} style={{ left: x + "%", insetBlockStart: y + "%" }}
                aria-pressed={i === current.index} aria-label={t.sessionOf(i + 1, rows.length)}
                onClick={() => choose(rows[i]!.from)} />)}
            {points.length > 6 && <span aria-hidden="true" className={s.point} data-marker=""
              style={{ left: points[current.index]!.x + "%", insetBlockStart: points[current.index]!.y + "%" }} />}
            {points.length > 6 && <input className={s.range} type="range" min={1} max={rows.length}
              aria-label="Odaberi sesiju na grafikonu" aria-valuetext={t.sessionOf(current.index + 1, rows.length) + ", " + current.day}
              value={current.index + 1} onChange={event => choose(rows[event.target.valueAsNumber - 1]!.from)} />}
          </div>
          <figcaption>
            <span>{rows[0]!.day}</span>
            <span>Zbroj minuta pisanja po sesijama</span>
            <span>{rows.at(-1)!.day}</span>
          </figcaption>
        </figure>}
        <div className={s.session}>
          <div>
            <div className={s.picker}>
              {rows.length > 1 && <button type="button" aria-label={t.prevSession} disabled={!previous}
                onClick={() => previous && choose(previous.from)}><Icon name="right" /></button>}
              <div className={s.choice}>
                <span aria-hidden="true">{t.sessionOf(current.index + 1, rows.length)}<Icon name="down" /></span>
                <select id="odabrana-sesija" ref={picker} aria-label="Sesija pisanja" aria-describedby={gradient + "-time"}
                  value={current.from} onChange={event => choose(event.target.value)}>
                  {rows.map(r => <option key={r.index} value={r.from}>{t.sessionOf(r.index + 1, rows.length)}, {r.day}, {r.time}</option>)}
                </select>
              </div>
              {rows.length > 1 && <button type="button" aria-label={t.nextSession} disabled={!next}
                onClick={() => next && choose(next.from)}><Icon name="right" /></button>}
            </div>
            <span id={gradient + "-time"} className={s.time} aria-live="polite" aria-atomic="true">
              {current.day}, {current.time}, {duration(current.minutes)}
            </span>
          </div>
          <a href={replayLink(replayHref, origin, { kind: "session", at: current.from }) + "&predano=" + revision}>
            <Icon name="play" />Pokreni sesiju
          </a>
        </div>
      </>}
      {role === "teacher" && tools}
    </section>
  );
}
