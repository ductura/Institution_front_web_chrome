// "Za razgovor" (Daniel 24. 12. 2026.): the places to open together with the student, each a link to its change in the replay, and
// the student's own notes. The first few are shown and all of them open in a window; nothing is ranked.
import { useState } from "react";
import { Dialog } from "@ductura/ui";

import { replayLink, type ReplayOrigin, type ReplayTarget } from "../../shared/replay-entry/entry";
import { KindIcon } from "../n09/KindIcon";
import type { ChangeAt } from "../work-overview/change-at";
import { overviewMessages } from "../work-overview/messages.hr";
import { EventIcon } from "../work-overview/EventIcon";
import kinds from "../work-overview/kinds.module.css";
import { originMessages as m } from "./messages.hr";
import { dayOf, type Moment, type Unlisted } from "./moments";
import styles from "./origin.module.css";
import { sentMarks } from "../work-overview/useSent";
import type { N10Version } from "../n10/model";

const FIRST = 6;

type Sent = ReturnType<typeof sentMarks>[number];
type Entry = Moment | Sent;
type Filter = "all" | "paste" | "assistant" | "versions";
const isSent = (x: Entry): x is Sent => x.kind === "review" || x.kind === "submitted";
const matches = (filter: Filter, x: Entry) => filter === "all" || (filter === "versions" ? isSent(x) : x.kind === filter);

/** The very change once the record is read; until then, and where the record names none, the session around the minute. */
function target(moment: Exclude<Moment, { kind: "note" }>, changeAt: ChangeAt | null): ReplayTarget {
  const index = moment.kind === "gap" ? null : changeAt?.({ ...moment, from: moment.at }) ?? null;
  return index === null ? { kind: "place", at: moment.at } : { kind: "step", index };
}

function Item({ moment, replayHref, from, changeAt }: { moment: Moment; replayHref: string | null; from: ReplayOrigin; changeAt: ChangeAt | null }) {
  const destination = moment.kind === "note" || replayHref === null ? null : target(moment, changeAt);
  const row = <>
    <span className={styles.icon} data-kind={moment.kind}>
      {moment.kind === "note" ? <KindIcon name="replace" size={16} /> : moment.kind === "gap" ? <KindIcon name="compare" size={16} /> : <EventIcon kind={moment.kind} />}
    </span>
    {moment.kind === "note" ? <span className={styles.note}><span className="visually-hidden">{m.note}: </span>„{moment.text}”</span>
      : <span>{moment.kind === "paste" ? m.moment.paste(moment.characters) : m.moment[moment.kind]}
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

export default function Talk({ moments, unlisted, replayHref, replayOrigin = "summary", plain = false, changeAt = null, versions }: {
  moments: readonly Moment[]; unlisted: Unlisted; replayHref: string | null; replayOrigin?: ReplayOrigin;
  /** Inside a window: no card of its own. */
  plain?: boolean;
  changeAt?: ChangeAt | null;
  /** Given: a column beside the page, with the versions sent among the places, every item listed and a row of filters. */
  versions?: readonly N10Version[];
}) {
  const [all, setAll] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const rail = versions !== undefined;
  const entries: readonly Entry[] = rail ? [...moments, ...sentMarks(versions)].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)) : moments;
  const count = (f: Filter) => entries.filter((x) => matches(f, x)).length;
  // A filter that would show nothing or everything is not offered.
  const filters = rail ? (["paste", "assistant", "versions"] as const).filter((f) => count(f) > 0 && count(f) < entries.length) : [];
  const chosen: Filter = filter !== "all" && filters.includes(filter) ? filter : "all";
  // One more than the first few is shown at once instead of behind a window.
  const cut = !rail && entries.length > FIRST + 1 ? FIRST : entries.length;
  const list = (items: readonly Entry[]) => <ul className={styles.moments}>{items.map((x, i) => isSent(x)
    ? <SentItem key={`${x.kind}:${x.at}:${i}`} sent={x} />
    : <Item key={`${x.kind}:${x.at}:${i}`} moment={x} replayHref={replayHref} from={replayOrigin} changeAt={changeAt} />)}</ul>;
  const whole = !unlisted.details && !unlisted.notes && unlisted.smaller === null;
  return (
    <section className={`${rail ? styles.rail : plain ? styles.plain : `panel ${styles.card}`} ${kinds.kinds}`} aria-labelledby="za-razgovor">
      <h2 id="za-razgovor">{m.talk}</h2>
      {filters.length > 0 && <div className={styles.filters} role="group" aria-label={m.filters}>
        {(["all", ...filters] as const).map((f) => <button key={f} type="button" aria-pressed={chosen === f} onClick={() => setFilter(f)}>{m.filter[f]} {count(f)}</button>)}
      </div>}
      {entries.length === 0 ? whole && <p className={styles.quiet}>{m.talkEmpty}</p> : list(entries.slice(0, cut).filter((x) => matches(chosen, x)))}
      {cut < entries.length && <button type="button" className={styles.rest} aria-haspopup="dialog" onClick={() => setAll(true)}>{m.all(entries.length)}</button>}
      <Dialog open={all} page sheet title={`${m.talk}, ${m.count(entries.length)}`} onClose={() => setAll(false)}><div className={`${styles.columns} ${kinds.kinds}`}>{list(entries)}</div></Dialog>
      {unlisted.smaller !== null && <p className={styles.quiet}>{m.smaller(unlisted.smaller.count, unlisted.smaller.below)}</p>}
      {unlisted.details && <p className={styles.quiet}>{m.detailsUnread}</p>}
      {unlisted.notes && <p className={styles.quiet}>{m.notesUnread}</p>}
    </section>
  );
}
