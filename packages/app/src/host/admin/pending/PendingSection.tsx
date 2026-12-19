"use client";

import { Card } from "@ductura/ui";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";

import { readOpenings } from "../course-openings/read";
import { displayName } from "../../institution/views";
import { readTeacherRoles } from "../../institution/reads";
import { pendingMessages as t } from "./messages.hr";
import { ageOf, pendingItems, type Age, type PendingInput, type PendingItem } from "./model";
import styles from "./pending.module.css";

const ageText = (age: Age): string =>
  age.unit === "unknown" ? t.ageUnknown : age.unit === "now" ? t.ageNow : (age.unit === "hours" ? t.ageHours : t.ageDays).replace("{n}", String(age.n));

/** "Što čeka mene": one row per waiting item with its age and one link to the screen that handles it. */
export default function PendingSection({ base }: { base: string }) {
  const [items, setItems] = useState<readonly PendingItem[] | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([readTeacherRoles(), readOpenings()]).then(([roles, openings]) => {
      if (!live) return;
      const input: PendingInput = {
        candidates: roles.kind === "ok" ? roles.value.pending.map((p) => ({ personId: p.personId, name: displayName(p.name, t.unnamed) })) : [],
        openings: openings.kind === "ok" ? openings.value.openings : [],
        // Exports and problem reports join once their reads exist; never show sample rows to real admins.
        other: [],
      };
      setItems(pendingItems(input));
    });
    return () => { live = false; };
  }, []);

  const now = Date.now();
  return (
    <Card level={2} title={t.title} busy={items === null}>
      {items === null ? null : items.length === 0 ? <p className={styles.empty}>{t.empty}</p> : (
        <ul className={styles.list}>
          {items.map((item) => (
            <li key={item.id} className={styles.row}>
              <span className={styles.kind}>{t.kind[item.kind]}</span>
              <span className={styles.what}>{item.description}</span>
              <span className={styles.age}>{ageText(ageOf(item.since, now))}</span>
              <a className={styles.action} href={appHref(base, item.path)}>{t.action[item.kind]}</a>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
