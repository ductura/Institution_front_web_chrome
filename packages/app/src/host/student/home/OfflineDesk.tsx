"use client";

// NF-S-OFFLINE-WEB-2: the student's desk without a network. Only the works this person already opened on this device
// (offline-desk.ts), each with its way back into the editor; what is not possible offline is said plainly: a work
// never opened here, and a submission. Nothing here is a measure of time or of the person.
import { useEffect, useState } from "react";
import { Button, LinkArrow, ListRow, ListRows } from "@ductura/ui";

import { appHref } from "../../../../../../src/components/index.ts";
import { useHost } from "../../context";
import { browserDeskDeps, readOfflineDesk, type OfflineDeskDeps, type OfflineDeskRead } from "./offline-desk";
import styles from "./Home.module.css";
import { homeText } from "./messages.hr";

const t = homeText.offline;

export function OfflineDesk({ onRetry, deps }: { onRetry: () => void; deps?: OfflineDeskDeps }) {
  const { base } = useHost();
  const [read, setRead] = useState<OfflineDeskRead | null>(null);
  useEffect(() => {
    let live = true;
    void readOfflineDesk(deps ?? browserDeskDeps())
      .catch((): OfflineDeskRead => ({ kind: "unreadable" }))
      .then((result) => { if (live) setRead(result); });
    return () => { live = false; };
  }, [deps]);

  let list;
  if (read === null) list = null;
  else if (read.kind === "nobody") list = <p className={styles.note}>{t.nobody}</p>;
  else if (read.kind === "unreadable") list = <p className={styles.note} role="alert">{t.unreadable}</p>;
  else if (read.works.length === 0) list = <p className={styles.note}>{t.none}</p>;
  else list = (
    <ListRows label={t.listLabel}>
      {read.works.map((work) => (
        <ListRow key={work.assignmentId} name={work.title} meta={work.course ?? undefined}
          action={<a className="btn" href={appHref(base, `/student/radni-prostor/${encodeURIComponent(work.assignmentId)}`)}
            aria-label={t.continueName(work.title)}>{t.continue}<LinkArrow /></a>} />
      ))}
    </ListRows>
  );

  return (
    <section className={styles.card} aria-labelledby="home-offline" aria-busy={read === null ? true : undefined} data-offline-desk="">
      <h2 id="home-offline">{t.heading}</h2>
      <p className={styles.note}>{t.body}</p>
      {list}
      <p className={styles.note}>{t.notHere}</p>
      <p className={styles.note}>{t.noSubmit}</p>
      <div><Button tone="secondary" onClick={onRetry}>{t.retry}</Button></div>
    </section>
  );
}
