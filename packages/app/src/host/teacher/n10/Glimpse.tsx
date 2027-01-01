"use client";

// 3-R09 and 3-R10: "Ukratko", the first thing on "Kako je rad nastao": how many of each event the record holds, each card
// choosing what "Važna mjesta" lists, and up to five moments on one line of time, each a way into the replay. R-172: what the
// numbers are of. 3-R14: what the record does not say, beside them.
import { useContext, type ReactNode } from "react";

import type { ProcessSummaryV1 } from "../../../../../../src/client/process-summary";
import { declaredGapMinute, stepsNotReceivedOf } from "../../../../../../src/components/summary/steps-not-received";
import { replayLink, type ReplayOrigin } from "../../shared/replay-entry/entry";
import { KindIcon } from "../n09/KindIcon";
import type { ChangeAt } from "../work-overview/change-at";
import { EventIcon } from "../work-overview/EventIcon";
import kinds from "../work-overview/kinds.module.css";
import { inPeriod, usePeriod } from "../work-overview/period";
import { overviewMessages } from "../work-overview/messages.hr";
import { sentMarks } from "../work-overview/useSent";
import { originMessages } from "../work-origin/messages.hr";
import { dayOf } from "../work-origin/moments";
import { PlaceFilterContext, type PlaceFilter } from "../work-origin/place-filter";
import { target } from "../work-origin/Talk";
import styles from "./Glimpse.module.css";
import { glimpseMessages as t } from "./glimpse.hr";
import { keyMomentsOf, type KeyMoment } from "./key-moments";
import { at, type N10Version, type SummaryDetails } from "./model";
import { placesOnLine } from "./timeline";

export const LIMITS_ID = "sm-granice";

const Icon = ({ kind }: { kind: KeyMoment["kind"] | "versions" | "all" }) =>
  kind === "all" || kind === "versions" ? <KindIcon name={kind === "all" ? "replace" : "send"} size={16} />
    : kind === "start" || kind === "end" ? <KindIcon name="play" size={16} />
    : kind === "gap" ? <KindIcon name="compare" size={16} /> : <EventIcon kind={kind} />;

const nameOf = (m: KeyMoment, narrowed: boolean): string => m.kind === "start" ? (narrowed ? t.periodStart : t.start)
  : m.kind === "end" ? (narrowed ? t.periodEnd : t.end) : originMessages.name[m.kind];
const colourOf = (kind: KeyMoment["kind"]) => (kind === "start" || kind === "end" ? "type" : kind);
/** The least distance of two moments on the line, in per cent: a 44 px target on the narrowest screen. */
const APART = 13;

export default function Glimpse({ summary, details, replayHref, changeAt = null, from = "summary", about, versions, page }: {
  summary: ProcessSummaryV1; details: SummaryDetails | null; replayHref: string | null; changeAt?: ChangeAt | null; from?: ReplayOrigin;
  /** The assignment, the kind of work and its AI rule the numbers are of (R-172). */
  about?: ReactNode;
  /** The versions sent, where the list beside the page shows them. */
  versions?: readonly N10Version[] | null;
  /** The summary page, where this stands away from it (beside the rubric): the counts and the limits lead there. */
  page?: string;
}) {
  const { chosen, choose } = useContext(PlaceFilterContext);
  const period = usePeriod();
  const moments = keyMomentsOf(summary, details, period);
  const places = placesOnLine(moments.map((m) => Date.parse(m.at)), APART, 12, 88);
  const link = (m: KeyMoment): string | null => {
    if (replayHref === null) return null;
    const to = m.kind === "start" || m.kind === "end" ? { kind: "place" as const, at: m.at } : target(m, changeAt);
    return replayLink(replayHref, from, to);
  };
  const transfers = (kind: "ai-transfer" | "import") => details === null ? null : details.keyEvents.filter((e) => e.kind === kind && inPeriod(period, e.at.from)).length;
  const sent = versions ? sentMarks(versions).filter((mark) => inPeriod(period, mark.at, 59_999)).length : 0;
  // The pastes the record only counts have no time, so where there are any, the number of pastes stays that of the whole work.
  const untimed = summary.pastes.smallerCount;
  const counts: readonly (readonly [Exclude<PlaceFilter, "all">, number | null])[] = [
    ["paste", untimed > 0 ? summary.pastes.listed.length + untimed : summary.pastes.listed.filter((p) => inPeriod(period, p.at.from)).length],
    ["assistant", transfers("ai-transfer")],
    ["import", transfers("import")],
    ["gap", summary.gaps.items.filter((g) => inPeriod(period, g.previousEndedAt)).length + stepsNotReceivedOf(summary).filter((s) => inPeriod(period, declaredGapMinute(s))).length],
    ...(sent > 0 ? [["versions", sent] as const] : []),
  ];
  const press = (kind: PlaceFilter) => {
    choose(chosen === kind ? "all" : kind);
    // Under the page on a narrow screen, so the choice is brought into view.
    if (window.matchMedia?.("(max-width: 1199px)").matches) document.getElementById("za-razgovor")?.scrollIntoView?.({ block: "start" });
  };
  return (
    <section className={`${styles.glimpse} ${kinds.kinds}`} aria-labelledby="ukratko" data-glimpse="">
      <h2 id="ukratko">{t.title}</h2>
      <div className={styles.counts} role="group" aria-label={originMessages.filters}>
        {counts.map(([kind, count]) => {
          const shown = <>
            <Icon kind={kind} /><b>{count ?? t.unread}</b><span>{t.count[kind]}{kind === "paste" && period !== null && untimed > 0 && <small> {overviewMessages.wholeWork.toLowerCase()}</small>}</span>
          </>;
          return page === undefined
            ? <button key={kind} type="button" data-kind={kind} aria-pressed={chosen === kind} aria-controls="za-razgovor" disabled={!count && chosen !== kind} onClick={() => press(kind)}>{shown}</button>
            : <a key={kind} data-kind={kind} href={page}>{shown}</a>;
        })}
      </div>
      {moments.length > 0 && <ol className={styles.line} aria-label={t.moments}>
        {moments.map((m, i) => {
          const href = link(m);
          const short = dayOf(m.at);
          // The link's name starts with the words it shows.
          const name = [`${nameOf(m, period !== null)} ${short}`, m.kind === "paste" ? originMessages.moment.paste(m.characters) : null, at(m.at),
            typeof m.session === "number" ? originMessages.session(m.session) : null].filter(Boolean).join(", ");
          const mark = <>
            <span className={styles.sign}><Icon kind={m.kind} /></span>
            <span className={styles.label}><b>{nameOf(m, period !== null)}</b>{" "}<small>{short}</small></span>
          </>;
          return <li key={`${m.kind}:${m.at}:${i}`} data-kind={colourOf(m.kind)} style={{ left: `${places[i]}%` }}>
            {href === null ? <div title={name}>{mark}</div> : <a href={href} aria-label={name} title={name}>{mark}</a>}
          </li>;
        })}
      </ol>}
      {about}
      <p className={styles.note}>{t.limits} <a href={`${page ?? ""}#${LIMITS_ID}`} data-jump={page === undefined ? "" : undefined}>{t.limitsMore}</a></p>
    </section>
  );
}
