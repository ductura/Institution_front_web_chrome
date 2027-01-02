"use client";

import { Button } from "@ductura/ui";

import { publishCheckHr as text } from "./messages.hr";
import styles from "./publish-checklist.module.css";

/** `target` is the id of the place in the form; without one there is nothing to open before publishing. */
export type PublishCheck = Readonly<{ label: string; state: string; target?: string }>;

/** EF-194: the four things to look over before publishing. It never stops the publishing. */
export function PublishChecklist({ items, onOpen }: { items: readonly PublishCheck[]; onOpen: (target: string) => void }) {
  return (
    <section className={styles.box} aria-labelledby="pc-h">
      <h3 id="pc-h">{text.title}</h3>
      <ul className={styles.list}>
        {items.map(({ label, state, target }) => (
          <li key={label}>
            <span>{label}</span>
            <strong>{state}</strong>
            {target && <Button type="button" tone="secondary" aria-label={text.open(label)} onClick={() => onOpen(target)}>Uredi</Button>}
          </li>
        ))}
      </ul>
    </section>
  );
}
