// "Za razgovor", as a column "Važna mjesta" (Daniel 24. 12. 2026.): the places to open together with the student, each a link to its change in the replay, and
// the student's own notes. The first few are shown and all of them open in a window; nothing is ranked.
import { useContext, useState } from "react";
import { Dialog } from "@ductura/ui";

import { replayLink, type ReplayOrigin, type ReplayTarget } from "../../shared/replay-entry/entry";
import { KindIcon } from "../n09/KindIcon";
import type { ChangeAt } from "../work-overview/change-at";
import { overviewMessages } from "../work-overview/messages.hr";
import { inPeriod, usePeriod } from "../work-overview/period";
import { EventIcon } from "../work-overview/EventIcon";
import kinds from "../work-overview/kinds.module.css";
import { originMessages as m } from "./messages.hr";
import { dayOf, type Moment, type Unlisted } from "./moments";
import { PlaceFilterContext, type PlaceFilter } from "./place-filter";
import styles from "./origin.module.css";
import { sentMarks } from "../work-overview/useSent";
import type { N10Version } from "../n10/model";
import { fileNameAt, useImportFiles } from "./import-files";

const FIRST = 6;

type Sent = ReturnType<typeof sentMarks>[number];
type Entry = Moment | Sent;
const isSent = (x: Entry): x is Sent => x.kind === "review" || x.kind === "submitted";
const matches = (filter: PlaceFilter, x: Entry) => filter === "all" || (filter === "versions" ? isSent(x) : x.kind === filter);

/** The very change once the record is read; until then, and where the record names none, the session around the minute. */
export function target(moment: Exclude<Moment, { kind: "note" }>, changeAt: ChangeAt | null): ReplayTarget {
  const index = moment.kind === "gap" ? null : changeAt?.({ ...moment, from: moment.at }) ?? null;
  return index === null ? { kind: "place", at: moment.at } : { kind: "step", index };
}

function ImportName({ at, to }: { at: string; to: string }) {
  const name = fileNameAt(useImportFiles(), at, to);
  return name === null ? null : <><br /><small>{name}</small></>;
}

function Item({ moment, replayHref, from, changeAt }: { moment: Moment; replayHref: string | null; from: ReplayOrigin; changeAt: ChangeAt | null }) {
  const destination = moment.kind === "note" || replayHref === null ? null : target(moment, changeAt);
  const row = <>
    <span className={styles.icon} data-kind={moment.kind}>
      {moment.kind === "note" ? <KindIcon name="replace" size={16} /> : moment.kind === "gap" ? <KindIcon name="compare" size={16} /> : <EventIcon kind={moment.kind} />}
    </span>
    {moment.kind === "note" ? <span className={styles.note}><span className="visually-hidden">{m.note}: </span>„{moment.text}”</span>
      : <span>{moment.kind === "paste" ? m.moment.paste(moment.characters) : moment.kind === "gap" && moment.line ? moment.line : m.moment[moment.kind]}
        {moment.kind === "import" && <ImportName at={moment.at} to={moment.to} />}
        {destination && <><br /><small>{destination.kind === "step" ? m.openChange : m.findSession}</small></>}
      </span>}
    <span className={styles.day}>{moment.kind !== "note" && typeof moment.session === "number" && <>{m.session(moment.session)}, </>}{dayOf(moment.at)}</span>
  </>;
  // A note belongs to the submission and not to a minute of writing, so it leads nowhere.
  return <li>{destination === null || replayHref === null ? <div className={styles.moment}>{row}</div>
    : <a className={styles.moment} href={replayLink(replayHref, from, destination)}>{row}</a>}</li>;
}

function SentItem({ sent }: { sent: Sent }) {
  return <li><div className={styles.moment}>
    <span className={styles.icon}><EventIcon kind={sent.kind} /></span>
    <span>{overviewMessages.events[sent.kind]}</span>
    <span className={styles.day}>{dayOf(sent.at)}</span>
  </div></li>;
}

/** A row of the column: the kind in its colour, what happened and, where the record has a place, the way to it. */
function Place({ entry, replayHref, from, changeAt }: { entry: Entry; replayHref: string | null; from: ReplayOrigin; changeAt: ChangeAt | null }) {
  const destination = isSent(entry) || entry.kind === "note" || replayHref === null ? null : target(entry, changeAt);
  const line = isSent(entry) ? overviewMessages.events[entry.kind]
    : entry.kind === "note" ? <span className={styles.note}>„{entry.text}”</span>
    : entry.kind === "paste" ? m.moment.paste(entry.characters) : entry.kind === "gap" && entry.line ? entry.line : m.moment[entry.kind];
  return <li className={styles.place} data-kind={entry.kind}>
    <span className={styles.sign} aria-hidden="true">
      {isSent(entry) ? <EventIcon kind={entry.kind} /> : entry.kind === "note" ? <KindIcon name="replace" size={16} />
        : entry.kind === "gap" ? <KindIcon name="compare" size={16} /> : <EventIcon kind={entry.kind} />}
    </span>
    <b>{m.name[entry.kind]}</b>
    <p>{line}{!isSent(entry) && entry.kind === "import" && <ImportName at={entry.at} to={entry.to} />}</p>
    {destination && replayHref !== null && <a href={replayLink(replayHref, from, destination)}>
      <span>{destination.kind === "step" ? m.showPlace : m.findSession}</span><span className={styles.arrow} aria-hidden="true"> →</span>
    </a>}
  </li>;
}

type Span = { readonly from: string; readonly to: string };

/** Neighbours of one session stand under its number and date; what belongs to none stands under its own day. */
function bySession(entries: readonly Entry[], sessions: readonly Span[]) {
  const groups: { key: string; session: number | null; day: string; items: Entry[] }[] = [];
  for (const entry of entries) {
    const at = Date.parse(entry.at);
    // A note belongs to the submission and not to a minute of writing.
    const i = entry.kind === "note" ? -1 : sessions.findIndex((s) => Date.parse(s.from) <= at && at <= Date.parse(s.to));
    const session = i >= 0 ? i + 1 : !isSent(entry) && entry.kind !== "note" ? entry.session ?? null : null;
    const day = dayOf(i >= 0 ? sessions[i]!.from : entry.at);
    const key = session === null ? `day:${day}` : `session:${session}`;
    const last = groups.at(-1);
    if (last?.key === key) last.items.push(entry);
    else groups.push({ key, session, day, items: [entry] });
  }
  return groups;
}

export default function Talk({ moments, unlisted, replayHref, replayOrigin = "summary", plain = false, changeAt = null, versions, sessions = [] }: {
  moments: readonly Moment[]; unlisted: Unlisted; replayHref: string | null; replayOrigin?: ReplayOrigin;
  /** Inside a window: no card of its own. */
  plain?: boolean;
  changeAt?: ChangeAt | null;
  /** Given: a column beside the page, with the versions sent among the places and every item listed, or those the cards chose. */
  versions?: readonly N10Version[];
  /** The sessions of the record, so that a version sent within one stands with it. */
  sessions?: readonly Span[];
}) {
  const [all, setAll] = useState(false);
  const { chosen } = useContext(PlaceFilterContext);
  const rail = versions !== undefined;
  const period = usePeriod();
  const every: readonly Entry[] = rail ? [...moments, ...sentMarks(versions)].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)) : moments;
  // A note belongs to the submission and not to a time of writing, so no period holds it.
  const entries = period === null ? every : every.filter((x) => x.kind !== "note" && inPeriod(period, x.at, isSent(x) ? 59_999 : 0));
  // One more than the first few is shown at once instead of behind a window.
  const cut = !rail && entries.length > FIRST + 1 ? FIRST : entries.length;
  const list = (items: readonly Entry[]) => <ul className={styles.moments}>{items.map((x, i) => isSent(x)
    ? <SentItem key={`${x.kind}:${x.at}:${i}`} sent={x} />
    : <Item key={`${x.kind}:${x.at}:${i}`} moment={x} replayHref={replayHref} from={replayOrigin} changeAt={changeAt} />)}</ul>;
  const whole = !unlisted.details && !unlisted.notes && unlisted.smaller === null;
  return (
    <section className={`${rail ? styles.rail : plain ? styles.plain : `panel ${styles.card}`} ${kinds.kinds}`} aria-labelledby="za-razgovor" data-events={entries.length}>
      <h2 id="za-razgovor">{rail ? m.places : m.talk}</h2>
      {entries.length === 0 ? period !== null ? <p className={styles.quiet}>{overviewMessages.nothingInPeriod}</p> : whole && <p className={styles.quiet}>{m.talkEmpty}</p>
        : !rail ? list(entries.slice(0, cut)) : bySession(entries.filter((x) => matches(chosen, x)), sessions).map((g, i) => (
          <section key={`${g.key}:${i}`} className={styles.group} data-group={g.key}>
            <h3>{g.session === null ? g.day : <>{m.session(g.session)}<span>{g.day}</span></>}</h3>
            <ul className={styles.moments}>{g.items.map((x, n) => <Place key={`${x.kind}:${x.at}:${n}`} entry={x} replayHref={replayHref} from={replayOrigin} changeAt={changeAt} />)}</ul>
          </section>
        ))}
      {cut < entries.length && <button type="button" className={styles.rest} aria-haspopup="dialog" onClick={() => setAll(true)}>{m.all(entries.length)}</button>}
      <Dialog open={all} page sheet title={`${m.talk}, ${m.count(entries.length)}`} onClose={() => setAll(false)}><div className={`${styles.columns} ${kinds.kinds}`}>{list(entries)}</div></Dialog>
      {unlisted.smaller !== null && <p className={styles.quiet}>{period !== null && `${overviewMessages.wholeWorkAlso} `}{m.smaller(unlisted.smaller.count, unlisted.smaller.below)}</p>}
      {unlisted.details && <p className={styles.quiet}>{m.detailsUnread}</p>}
      {unlisted.notes && <p className={styles.quiet}>{m.notesUnread}</p>}
    </section>
  );
}
