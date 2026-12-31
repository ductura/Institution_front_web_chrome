"use client";

// 3-R09 and 3-R10: "Ukratko", the first thing on "Kako je rad nastao": how many of each event the record holds and up to five
// of its moments, each a way into the replay. R-172: what the numbers are of. 3-R14: what the record does not say, beside them.
import type { ReactNode } from "react";

import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { gapCount } from "../../../../../../src/components/summary/steps-not-received";
import { replayLink, type ReplayOrigin } from "../../shared/replay-entry/entry";
import { KindIcon } from "../n09/KindIcon";
import type { ChangeAt } from "../work-overview/change-at";
import { EventIcon } from "../work-overview/EventIcon";
import kinds from "../work-overview/kinds.module.css";
import { originMessages } from "../work-origin/messages.hr";
import { target } from "../work-origin/Talk";
import styles from "./Glimpse.module.css";
import { glimpseMessages as t } from "./glimpse.hr";
import { keyMomentsOf, type KeyMoment } from "./key-moments";
import { at, type SummaryDetails } from "./model";

export const LIMITS_ID = "sm-granice";

const Icon = ({ kind }: { kind: KeyMoment["kind"] }) =>
  kind === "start" || kind === "end" ? <KindIcon name="play" size={16} /> : kind === "gap" ? <KindIcon name="compare" size={16} /> : <EventIcon kind={kind} />;

const nameOf = (m: KeyMoment): string => (m.kind === "start" || m.kind === "end" ? t[m.kind] : originMessages.name[m.kind]);

export default function Glimpse({ summary, details, replayHref, changeAt = null, from = "summary", about }: {
  summary: ProcessSummaryV1; details: SummaryDetails | null; replayHref: string | null; changeAt?: ChangeAt | null; from?: ReplayOrigin;
  /** The assignment, the kind of work and its AI rule the numbers are of (R-172). */
  about?: ReactNode;
}) {
  const moments = keyMomentsOf(summary, details);
  const link = (m: KeyMoment): string | null => {
    if (replayHref === null) return null;
    const to = m.kind === "start" || m.kind === "end" ? { kind: "place" as const, at: m.at } : target(m, changeAt);
    return replayLink(replayHref, from, to);
  };
  const first = (kind: KeyMoment["kind"]) => moments.find((m) => m.kind === kind);
  const transfers = (kind: "ai-transfer" | "import") => details === null ? null : details.keyEvents.filter((e) => e.kind === kind).length;
  const counts = [
    ["paste", summary.pastes.listed.length + summary.pastes.smallerCount],
    ["assistant", transfers("ai-transfer")],
    ["import", transfers("import")],
    ["gap", gapCount(summary)],
  ] as const;
  return (
    <section className={`${styles.glimpse} ${kinds.kinds}`} aria-labelledby="ukratko" data-glimpse="">
      <h2 id="ukratko">{t.title}</h2>
      <ul className={styles.counts}>
        {counts.map(([kind, count]) => {
          const place = first(kind);
          const href = place ? link(place) : null;
          const words = <><Icon kind={kind} /><span>{t.count[kind]}</span><b>{count ?? t.unread}</b></>;
          return <li key={kind} data-kind={kind}>{href === null ? <span>{words}</span> : <a href={href}>{words}</a>}</li>;
        })}
      </ul>
      {moments.length > 0 && <ol className={styles.moments} aria-label={t.moments}>
        {moments.map((m, i) => {
          const href = link(m);
          const body = <>
            <span className={styles.kind}><Icon kind={m.kind} />{nameOf(m)}</span>
            {m.kind === "paste" && <span>{originMessages.moment.paste(m.characters)}</span>}
            <small>{at(m.at)}</small>
            {typeof m.session === "number" && <small>{originMessages.session(m.session)}</small>}
          </>;
          return <li key={`${m.kind}:${m.at}:${i}`} data-kind={m.kind}>{href === null ? <div>{body}</div> : <a href={href}>{body}</a>}</li>;
        })}
      </ol>}
      <p className={styles.note}>{t.rule}</p>
      {about}
      <p className={styles.note}>{t.limits} <a href={`#${LIMITS_ID}`} data-jump="">{t.limitsMore}</a></p>
    </section>
  );
}
