// "Za razgovor" (Daniel 24. 12. 2026.): the places to open together with the student, each a link to its session in the replay, and
// the student's own notes. The first few are shown and all of them open in a window; nothing is ranked.
import { useState } from "react";
import { Dialog } from "@ductura/ui";

import { replayLink, type ReplayOrigin } from "../../shared/replay-entry/entry";
import { KindIcon } from "../n09/KindIcon";
import { EventIcon } from "../work-overview/EventIcon";
import kinds from "../work-overview/kinds.module.css";
import { originMessages as m } from "./messages.hr";
import { dayOf, type Moment, type Unlisted } from "./moments";
import styles from "./origin.module.css";

const FIRST = 6;

function Item({ moment, replayHref, from }: { moment: Moment; replayHref: string | null; from: ReplayOrigin }) {
  const row = <>
    <span className={styles.icon} data-kind={moment.kind}>
      {moment.kind === "note" ? <KindIcon name="replace" size={16} /> : moment.kind === "gap" ? <KindIcon name="compare" size={16} /> : <EventIcon kind={moment.kind} />}
    </span>
    {moment.kind === "note" ? <span className={styles.note}><span className="visually-hidden">{m.note}: </span>„{moment.text}”</span>
      : <span>{moment.kind === "paste" ? m.moment.paste(moment.characters) : m.moment[moment.kind]}</span>}
    <span className={styles.day}>{moment.kind !== "note" && typeof moment.session === "number" && <>{m.session(moment.session)}, </>}{dayOf(moment.at)}</span>
  </>;
  // A note belongs to the submission and not to a minute of writing, so it leads nowhere.
  return <li>{moment.kind === "note" || replayHref === null ? <div className={styles.moment}>{row}</div>
    : <a className={styles.moment} href={replayLink(replayHref, from, { kind: "place", at: moment.at })}>{row}</a>}</li>;
}

export default function Talk({ moments, unlisted, replayHref, replayOrigin = "summary", plain = false }: {
  moments: readonly Moment[]; unlisted: Unlisted; replayHref: string | null; replayOrigin?: ReplayOrigin;
  /** Inside a window: no card of its own. */
  plain?: boolean;
}) {
  const [all, setAll] = useState(false);
  // One more than the first few is shown at once instead of behind a window.
  const cut = moments.length > FIRST + 1 ? FIRST : moments.length;
  const list = (items: readonly Moment[]) => <ul className={styles.moments}>{items.map((x, i) => <Item key={`${x.kind}:${x.at}:${i}`} moment={x} replayHref={replayHref} from={replayOrigin} />)}</ul>;
  const whole = !unlisted.details && !unlisted.notes && unlisted.smaller === null;
  return (
    <section className={`${plain ? styles.plain : `panel ${styles.card}`} ${kinds.kinds}`} aria-labelledby="za-razgovor">
      <h2 id="za-razgovor">{m.talk}</h2>
      {moments.length === 0 ? whole && <p className={styles.quiet}>{m.talkEmpty}</p> : list(moments.slice(0, cut))}
      {cut < moments.length && <button type="button" className={styles.rest} aria-haspopup="dialog" onClick={() => setAll(true)}>{m.all(moments.length)}</button>}
      <Dialog open={all} page sheet title={`${m.talk}, ${m.count(moments.length)}`} onClose={() => setAll(false)}><div className={`${styles.columns} ${kinds.kinds}`}>{list(moments)}</div></Dialog>
      {unlisted.smaller !== null && <p className={styles.quiet}>{m.smaller(unlisted.smaller.count, unlisted.smaller.below)}</p>}
      {unlisted.details && <p className={styles.quiet}>{m.detailsUnread}</p>}
      {unlisted.notes && <p className={styles.quiet}>{m.notesUnread}</p>}
    </section>
  );
}
