"use client";

import { useId, useSyncExternalStore } from "react";

import { useRegion } from "../../settings/region/use-region";
import { leafDate, weekdayOf } from "../home/format";
import { homeText } from "../home/messages.hr";
import sheet from "../sheet/sheet.module.css";
import styles from "./Notice.module.css";
import { summaryText } from "./messages.hr";
import { SummaryCriteria } from "./SummaryCriteria";
import { summaryLines, type SummaryInput } from "./summary";

const never = () => () => {};

/** P-8: "Ukratko", six lines beside the full notice, the deadline first as a large date. The time is the browser's, empty until mounted so server and client agree. */
export default function NoticeSummary({ view }: { view: SummaryInput & { readonly assignmentId: string } }) {
  const id = useId();
  const region = useRegion("hr");
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const lines = summaryLines(view, (iso) => (inBrowser ? region.deadline(iso) : "…"));
  const leaf = leafDate(view.dueAt);
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={sheet.head}>{summaryText.heading}</h2>
      <ul className={`${styles.facts} ${sheet.gap}`}>
        {lines.map((line, i) => {
          const cut = line.indexOf(": ");
          const named = cut > 0 && cut < 30;
          const text = named ? <><span className={styles.name}>{line.slice(0, cut + 1)}</span> {line.slice(cut + 2)}</> : line;
          return (
            <li key={line} className={i === 0 && leaf ? sheet.big : undefined}>
              {i === 0 && leaf ? <><b aria-hidden="true">{leaf.day}</b><span><strong aria-hidden="true">{homeText.mz.months[leaf.month - 1]}, {weekdayOf(view.dueAt)?.full}</strong>{text}</span></> : text}
            </li>
          );
        })}
      </ul>
      <SummaryCriteria assignmentId={view.assignmentId} />
    </section>
  );
}
