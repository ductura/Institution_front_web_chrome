"use client";

// LM-N4-WEB: above the quick source's search field: what will be sent, and the same query on Hrčak, CROSBI and
// Scholar. Those have no search route here, so they are the links the assistant already offers, opened by the student.
import { searchLinks } from "../assistant-chat/search-links";
import styles from "./ClaimSearchLinks.module.css";
import { CLAIM_MIN } from "./claim";
import { claimSourceHr as t } from "./messages.hr";

export function ClaimSearchLinks({ query }: { query: string }) {
  const text = query.trim();
  return (
    <div className={styles.claim}>
      <p>{t.note}</p>
      {text.length >= CLAIM_MIN && (
        <p className={styles.links}>
          <span>{t.linksLabel}</span>
          {searchLinks(text).map((l) => <a key={l.name} href={l.href} target="_blank" rel="noopener noreferrer">{l.name}</a>)}
        </p>
      )}
    </div>
  );
}
