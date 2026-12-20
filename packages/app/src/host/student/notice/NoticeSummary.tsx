"use client";

import { useSyncExternalStore } from "react";

import { Card } from "@ductura/ui";

import { useRegion } from "../../settings/region/use-region";
import styles from "./Notice.module.css";
import { summaryText } from "./messages.hr";
import { summaryLines, type SummaryInput } from "./summary";

const never = () => () => {};

/** P-8: "Ukratko", five lines above the full notice. The time is the browser's, empty until mounted so server and client agree. */
export default function NoticeSummary({ view }: { view: SummaryInput }) {
  const region = useRegion("hr");
  const inBrowser = useSyncExternalStore(never, () => true, () => false);
  const lines = summaryLines(view, (iso) => (inBrowser ? region.dateTime(iso) : "…"));
  return (
    <Card title={summaryText.heading} level={2}>
      {/* Daniel 18. 12.: rows under a rule, no dashes; "Rok: …" shows its label in its own column. */}
      <ul className={styles.facts}>
        {lines.map((line) => {
          const cut = line.indexOf(": ");
          return cut > 0 && cut < 30 ? (
            <li key={line}><span className={styles.factLabel}>{line.slice(0, cut)}<span className="visually-hidden">:</span></span> <span>{line.slice(cut + 2)}</span></li>
          ) : (
            <li key={line} className={styles.factWhole}>{line}</li>
          );
        })}
      </ul>
    </Card>
  );
}
