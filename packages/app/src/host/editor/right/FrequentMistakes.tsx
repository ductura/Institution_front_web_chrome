"use client";

import { Button } from "@ductura/ui";
import { useEffect, useState, useSyncExternalStore } from "react";
import { deviceOwner, DEVICE_OWNER_KEY } from "@/client/device-forget";
import { pagePerson, subscribePagePerson } from "@/client/page-person";
import { runChecks, type CheckId } from "@/components/editor/review/checks";
import { kindCounts, readIgnored, splitIgnored } from "@/components/editor/review/ignored";
import type { ReviewDoc } from "@/components/editor/review/model";
import { mistakesHr as t } from "./frequent-mistakes.messages.hr";
import v from "./PregledViews.module.css";

type Props = { documentId: string; doc: ReviewDoc; enabledCheckIds: readonly string[] | null };
type Kind = keyof typeof t.kinds;
const kinds = Object.keys(t.kinds) as Kind[];
const supported = (kind: CheckId): kind is Kind => Object.hasOwn(t.kinds, kind);
type Counts = Partial<Record<Kind, number>>;
type History = Record<string, Counts>;
const keyFor = (owner: string) => `ductura.editor.mistakes.v1:${owner}`;

function currentOwner() {
  const scope = pagePerson();
  return scope && /^[a-f0-9]{64}$/.test(scope) && deviceOwner() === scope ? scope : null;
}

function subscribeOwner(refresh: () => void) {
  const off = subscribePagePerson(refresh);
  const sync = (event: StorageEvent) => {
    if (event.key === null || event.key === DEVICE_OWNER_KEY) refresh();
  };
  window.addEventListener("storage", sync);
  return () => { off(); window.removeEventListener("storage", sync); };
}

// Finding keys contain excerpts. Keep only the latest category counts per work.
function read(owner: string): History | null {
  if (currentOwner() !== owner) return null;
  const raw = localStorage.getItem(keyFor(owner));
  if (raw === null) return null;
  const records = JSON.parse(raw);
  if (!records || typeof records !== "object" || Array.isArray(records)) throw new Error();
  const history: History = Object.create(null);
  for (const [id, row] of Object.entries(records)) {
    if (!row || typeof row !== "object") continue;
    const counts: Counts = {};
    for (const kind of kinds) {
      const n = (row as Counts)[kind];
      if (typeof n === "number" && Number.isSafeInteger(n) && n > 0) counts[kind] = n;
    }
    history[id] = counts;
  }
  return history;
}

function load(owner: string) {
  try { return read(owner); } catch { return "unavailable" as const; }
}

export default function FrequentMistakes(props: Props) {
  const current = useSyncExternalStore(subscribeOwner, currentOwner, () => null);
  // An account change must not let a still-open document feed another person's list.
  const [owner] = useState(pagePerson);
  return owner && current === owner && props.documentId ? <PersonalList {...props} owner={owner} /> : null;
}

function PersonalList({ owner, documentId, doc, enabledCheckIds }: Props & { owner: string }) {
  const [history, setHistory] = useState(() => load(owner));
  const [notice, setNotice] = useState("");
  const key = keyFor(owner);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (event.key === null || event.key === key) { setHistory(load(owner)); setNotice(""); }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [key, owner]);

  function change(action: "refresh" | "clear" | "stop") {
    if (currentOwner() !== owner) return;
    try {
      if (action === "stop") {
        localStorage.removeItem(key);
        setHistory(null);
        setNotice(t.stopped);
        return;
      }
      const latest = read(owner);
      if (latest === null && history !== null) { setHistory(null); setNotice(""); return; }
      let next: History = {};
      if (action === "refresh") {
        const enabled = kinds.filter(kind => enabledCheckIds === null || enabledCheckIds.includes(kind));
        const { open } = splitIgnored(runChecks(doc, enabled), readIgnored(localStorage, documentId));
        const counts: Counts = {};
        for (const { kind, n } of kindCounts(open)) if (supported(kind)) counts[kind] = n;
        next = { ...latest, [documentId]: counts };
      }
      if (currentOwner() !== owner) return;
      localStorage.setItem(key, JSON.stringify(next));
      setHistory(next);
      setNotice(action === "clear" ? t.cleared : t.updated);
    } catch { setNotice(t.failed); }
  }

  const snapshots = history && history !== "unavailable" ? Object.values(history) : [];
  const rows = kinds.map(kind => ({ kind, n: snapshots.reduce((total, counts) => total + (counts[kind] ?? 0), 0) }))
    .filter(row => row.n >= 2).sort((a, b) => b.n - a.n);
  return <section aria-label={t.title} className={v.box}>
    <h3>{t.title}</h3>
    <p>{t.intro}</p>
    {history === "unavailable" ? <p role="alert">{t.unavailable}</p> : <>
      <Button tone="quiet" onClick={() => change("refresh")}>{history ? t.refresh : t.start}</Button>
      {history && <>
        <p>{t.help}</p>
        {rows.length === 0 ? <p>{t.empty}</p> : <ul className={v.list}>
          {rows.map(({ kind, n }) => {
            const [label, detail, example] = t.kinds[kind];
            return <li key={kind}>
              <div className={v.item}><strong>{label}</strong><span className={v.chip}>{t.count(n)}</span></div>
              <p>{detail}</p><p><b>{t.example}</b> {example}</p>
            </li>;
          })}
        </ul>}
        <Button tone="quiet" onClick={() => change("clear")}>{t.clear}</Button>
      </>}
    </>}
    {history && <Button tone="quiet" onClick={() => change("stop")}>{t.stop}</Button>}
    <p role={notice === t.failed ? "alert" : "status"}>{notice}</p>
  </section>;
}
