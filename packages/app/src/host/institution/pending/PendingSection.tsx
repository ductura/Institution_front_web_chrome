"use client";

import { Card, Select } from "@ductura/ui";
import { useEffect, useState } from "react";

import { appHref } from "@/components/index";

import { readOpenings } from "../course-openings/read";
import { displayName } from "../views";
import { readTeacherRoles } from "../reads";
import { pendingMessages as t } from "./messages.hr";
import { matchesAge, ageOf, pendingItems, type Age, type PendingInput, type PendingItem } from "./model";
import styles from "./pending.module.css";

const ageText = (age: Age): string =>
  age.unit === "unknown" ? t.ageUnknown : age.unit === "now" ? t.ageNow : (age.unit === "hours" ? t.ageHours : t.ageDays).replace("{n}", String(age.n));

/** "Što čeka mene": one row per waiting item with its age and one link to the screen that handles it. */
export default function PendingSection({ base }: { base: string }) {
  const [items, setItems] = useState<readonly PendingItem[] | null>(null);
  const [kind, filter] = useState("");
  const [age, setAge] = useState("");
  const [order, sort] = useState("old");
  const [partial, warn] = useState(false);
  useEffect(() => {
    let live = true;
    void Promise.all([readTeacherRoles(), readOpenings()]).then(([roles, openings]) => {
      if (!live) return;
      warn(roles.kind !== "ok" || openings.kind !== "ok");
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
  const visible = (items ?? []).filter(item => (!kind || item.kind === kind) && matchesAge(item.since, now, age));
  if (order === "new") visible.sort((a, b) => (b.since ? Date.parse(b.since) : 0) - (a.since ? Date.parse(a.since) : 0));
  return (
    <Card level={2} title={t.title} busy={items === null}>
      {partial && <p role="status">Popis možda nije potpun. Dio podataka nije učitan.</p>}
      {items && items.length > 1 && <div className={styles.filters}>
        <Select label="Vrsta zahtjeva" value={kind} onChange={event => filter(event.target.value)}
          options={[{ value: "", label: "Sve vrste" }, ...Array.from(new Set(items.map(item => item.kind)), value => ({ value, label: t.kind[value] }))]} />
        <Select label="Vrijeme čekanja" value={age} onChange={event => setAge(event.target.value)}
          options={[{ value: "", label: "Sva razdoblja" }, { value: "day", label: "Manje od 24 sata" },
            { value: "week", label: "Od 1 do 6 dana" }, { value: "older", label: "7 ili više dana" }, { value: "unknown", label: "Bez datuma" }]} />
        <Select label="Redoslijed" value={order} onChange={event => sort(event.target.value)}
          options={[{ value: "old", label: "Najstariji prvo" }, { value: "new", label: "Najnoviji prvo" }]} />
      </div>}
      {items && items.length > 0 && !visible.length && <p role="status">Nema zahtjeva za odabrane filtre.</p>}
      {items === null ? null : items.length === 0 ? (partial ? null : <p className={styles.empty}>{t.empty}</p>) : (
        <ul className={styles.list}>
          {visible.map((item) => (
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
