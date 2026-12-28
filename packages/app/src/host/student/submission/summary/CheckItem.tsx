"use client";

// WEB-PREDAJA-SAZETO (Daniel 12. 12.): one check of step 3 as a row ("Treba pogledati") or one word of a line
// ("U redu"). Both are a `details`: the line names the check with its mark, and opening it shows the full
// sentence and everything the check has. The mark says its state in words for a screen reader; colour is never
// the only sign (count, tick or question mark).
import type { ReactNode } from "react";

import type { Check } from "./checks-model";
import styles from "./CheckItem.module.css";
import { checksText as c } from "./messages.hr";

export default function CheckItem({ check, variant, sentence, sentenceId, open, unread, children }: {
  readonly check: Check;
  /** The check could not be read (not merely still loading): its sentence is in the error colour. */
  readonly unread?: boolean;
  readonly variant: "row" | "word";
  /** The check's full sentence: under the name in a row, under the opened word in the line. */
  readonly sentence: ReactNode;
  readonly sentenceId?: string;
  readonly open?: boolean;
  readonly children?: ReactNode;
}) {
  const badge = check.state === "ok" ? { mark: "✓", words: c.badge.ok }
    : check.state === "unknown" ? { mark: "?", words: c.badge.unknown }
    : check.state === "act" ? { mark: "!", words: c.badge.act }
    : { mark: check.count === undefined ? "!" : String(check.count), words: undefined };
  return (
    <details className={variant === "row" ? styles.row : styles.word} data-check={check.key} data-state={check.state} open={open}>
      <summary>
        <span className={styles.mark}>
          <span aria-hidden={badge.words === undefined ? undefined : true}>{badge.mark}</span>
          {badge.words !== undefined && <span className="visually-hidden">{badge.words}</span>}
        </span>
        <span className={styles.name}>{c.names[check.key]}</span>
        {/* A word says its sentence to a screen reader on the line, and to the eye once opened: one element,
            hidden to the eye while it is closed, so the sentence is never written twice. */}
        {/* S-08 R8: what could not be read is written in the error colour. */}
        <span className={[styles.sentence, unread ? styles.error : ""].join(" ").trim()} id={sentenceId}>{sentence}</span>
      </summary>
      <div className={styles.body}>
        {children}
      </div>
    </details>
  );
}
