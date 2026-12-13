"use client";

// WEB-PREDAJA-SAZETO (Daniel 12. 12.): one check of step 3 as a card ("Treba pogledati") or a small tile
// ("U redu"). Both are a `details`: the line names the check with the app's icon and a badge, and opening it
// shows the full sentence and everything the check had before (nothing removed, only folded). The badge says
// its state in words for a screen reader; colour is never the only sign (count, tick or question mark).
import type { ReactNode } from "react";

import type { Check } from "./checks-model";
import styles from "./CheckItem.module.css";
import { checksText as c } from "./messages.hr";

export default function CheckItem({ check, variant, sentence, sentenceId, open, unread, children }: {
  readonly check: Check;
  /** The check could not be read (not merely still loading): its sentence is in the error colour. */
  readonly unread?: boolean;
  readonly variant: "card" | "tile";
  /** The check's full sentence: under the name on a card, inside the opened tile. */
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
    <details className={variant === "card" ? styles.card : styles.tile} data-check={check.key} data-state={check.state} open={open}>
      <summary className={styles.line}>
        <span className={styles.icon} aria-hidden="true" />
        <span className={styles.name}>{c.names[check.key]}</span>
        <span className={styles.badge} data-state={check.state}>
          <span aria-hidden={badge.words === undefined ? undefined : true}>{badge.mark}</span>
          {badge.words !== undefined && <span className="visually-hidden">{badge.words}</span>}
        </span>
        {/* A tile says its sentence to a screen reader on the line, and to the eye once opened: one element,
            hidden to the eye while the tile is closed, so the sentence is never written twice. */}
        {/* S-08 R8: what could not be read is written in the error colour. */}
        <span className={[variant === "card" ? styles.sentence : styles.full, unread ? styles.error : ""].join(" ").trim()}
          id={sentenceId}>{sentence}</span>
      </summary>
      <div className={styles.body}>
        {children}
      </div>
    </details>
  );
}
