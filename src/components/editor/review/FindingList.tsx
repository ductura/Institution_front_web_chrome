"use client";

// WEB-LEKTA-SAVJETI: the findings of Pregled in the sample paper's markup (ogledni-rad review.js and faculties.js
// `checkPane`): the kind in bold with its tag, the quoted place as `blockquote.excerpt`, the reason as a line, and a
// wrapping row of quiet buttons ("Pokaži u radu" with ArrowUpRight in the sample, here "Idi na nalaz").
// Same list semantics and actions as CheckActionList; required findings come before advice, and in each the quickest to solve come first (ED-POB-179).
import { OglEmpty, OglIcon, oglStyles } from "@/components/editor/ogl-dialog/parts";
import type { Finding } from "./checks";
import styles from "./FindingList.module.css";
import { reviewMessagesHr as t } from "./messages.hr";
import { ACTION_GO, ACTION_IGNORE, byEffort, detailOf, effortOf, titleOf } from "./view";

type Props = {
  findings: readonly Finding[];
  onAction: (selection: { findingId: string; actionId: string }) => void;
};

/** The reason without the "Savjet:" prefix when the tag above already says it is advice. */
export function reasonOf(finding: Finding): string {
  const detail = detailOf(finding);
  return finding.severity === "advisory" ? detail.replace(/^Savjet:\s*/u, "") : detail;
}

export function FindingList({ findings, onAction }: Props) {
  if (findings.length === 0) return <div role="status"><OglEmpty>{t.empty}</OglEmpty></div>;
  const ordered = byEffort(findings);
  return (
    <ul className={styles.list} aria-label={t.list}>
      {ordered.map((finding) => {
        const id = finding.id;
        const advice = finding.severity === "advisory";
        return (
          <li key={id} className={styles.item} data-finding-id={id} tabIndex={-1} data-severity={finding.severity} data-effort={effortOf(finding)}>
            <div className={`${oglStyles.flex} ${oglStyles.between}`}>
              <b className={styles.title}>{titleOf(finding)}</b>
              <small className={advice ? styles.advice : styles.required}>{advice ? t.advisory : t.required} · {t.effort[effortOf(finding)]}</small>
            </div>
            {finding.excerpt ? <blockquote className={oglStyles.excerpt}>{finding.excerpt}</blockquote> : null}
            <p className={styles.reason}>{reasonOf(finding)}</p>
            <div className={`${oglStyles.flex} ${oglStyles.wrap}`}>
              <button type="button" className={oglStyles.quiet} onClick={() => onAction({ findingId: id, actionId: ACTION_GO })}>
                <OglIcon name="ArrowUpRight" size={16} />{t.goTo}
              </button>
              <button type="button" className={oglStyles.quiet} onClick={() => onAction({ findingId: id, actionId: ACTION_IGNORE })}>
                <OglIcon name="Check" size={16} />{t.notAnError}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
