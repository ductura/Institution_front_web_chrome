"use client";

import { type ReactNode, useId, useMemo, useState } from "react";
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { ReplaySender, ReplaySenders } from "@/client/replay-senders";
import replay from "@/components/replay/ReplayView.module.css";
import styles from "./Replay.module.css";
import { senderFilterMessages as m } from "./sender-filter.messages.hr";

type Name = ReplaySender["name"];
type Props = {
  player: Extract<ReplayPlayer, { ok: true }>;
  senders: (ReplaySenders & { names(): readonly Name[] }) | null | undefined;
  empty?: ReactNode;
  shownOf: (rawIndex: number) => number;
  onOpen: (button: HTMLButtonElement, shownIndex: number) => void;
};
type Hit = { at: number; description: string };
type Person = { label: string; hits: Hit[] };

function describe(change: ReplayPlayerChange): string {
  return change.suggestion ? m.suggestion : change.restore ? m.restore
    : change.resolution ? m.conflict : m.kind[change.kind];
}

// Only the verified player's steps can introduce names. A sender's name object
// is shared across their sessions. Keep that identity through grouping.
function choices(player: Props["player"], senders: Props["senders"], shownOf: Props["shownOf"]) {
  if (!senders || player.end !== "complete") return null;
  const hits = new Map<Name, Hit[]>();
  const groups = new Map<number, { name: Name | null; change: ReplayPlayerChange }>();
  const key = (label: string) => label.normalize("NFKC").toLocaleLowerCase("hr");
  for (const entry of player.entries) {
    if (entry.entry !== "change") continue;
    const { change } = entry;
    const sender = senders.senderAt(change.segment);
    if (!sender) return null;
    const { name } = sender;
    const at = shownOf(change.index);
    const group = groups.get(at);
    if (!group) groups.set(at, { name, change });
    else if (group.name !== name) group.name = null;
  }
  let limited = false;
  for (const [at, group] of groups) {
    if (!group.name) { limited = true; continue; }
    const items = hits.get(group.name) ?? [];
    items.push({ at, description: describe(group.change) });
    hits.set(group.name, items);
  }

  // The server breaks alphabetical ties with a record-local label. Keep its
  // order, never the order or number of changes, and never expose that label.
  const options: Person[] = [];
  const matches = new Map<string, Person[]>();
  for (const name of senders.names()) {
    const items = hits.get(name);
    if (!items) continue;
    hits.delete(name);
    const surname = name.familyName?.trim();
    const given = name.givenName?.trim();
    const label = given && surname ? (given + " " + surname).replace(/\s+/gu, " ") : "";
    if (!label || /\p{Cf}/u.test(label)) { limited = true; continue; }
    const person = { label, hits: items };
    const same = matches.get(key(label)) ?? [];
    same.push(person);
    matches.set(key(label), same);
    options.push(person);
  }
  if (hits.size || options.length < 2) return null;
  let numbered = false;
  for (const same of matches.values()) {
    if (same.length < 2) continue;
    numbered = true;
    same.forEach((person, i) => { person.label = m.distinguish(person.label, i + 1); });
  }
  // An account's literal name could itself look like a numbered option.
  if (new Set(options.map(p => key(p.label))).size !== options.length) return null;
  return { options, limited, numbered };
}

export function SenderFilter({ player, senders, shownOf, onOpen, empty }: Props) {
  const menu = useMemo(() => choices(player, senders, shownOf), [player, senders, shownOf]);
  const [picked, setPicked] = useState<{ person: Person; position: number } | null>(null);
  const id = useId();
  if (!menu) return empty ?? null;
  // A fresh player or mapping always owns fresh options, even for the same names.
  const current = picked && menu.options.includes(picked.person) ? picked : null;
  const position = current?.position ?? -1;
  const hits = current?.person.hits ?? [];
  const jump = (button: HTMLButtonElement, to: number) => {
    const hit = hits[to];
    if (!current || !hit) return;
    setPicked({ person: current.person, position: to });
    onOpen(button, hit.at);
  };
  return <div className={styles.ctl} role="group" aria-labelledby={id}>
    <strong id={id}>{m.title}</strong>
    <p id={id + "-note"} className={replay.meta}>{m.notice}{menu.numbered && " " + m.numbered}{menu.limited && " " + m.limited}</p>
    <label htmlFor={id + "-person"} className="lbl">{m.label}</label>
    <select id={id + "-person"} className={replay.select} aria-describedby={id + "-note"}
      value={current?.person.label ?? ""} onChange={event => {
        const person = menu.options.find(option => option.label === event.currentTarget.value);
        setPicked(person ? { person, position: -1 } : null);
      }}>
      <option value="">{m.choose}</option>
      {menu.options.map(person => <option key={person.label} value={person.label}>{person.label}</option>)}
    </select>
    {current && <>
      {/* Preserve the opener for focus return even at either end of the list. */}
      <button type="button" className="btn secondary" aria-disabled={!hits[position - 1]}
        onClick={event => jump(event.currentTarget, position - 1)}>{m.previous}</button>
      <button type="button" className="btn secondary" aria-disabled={!hits[position + 1]}
        onClick={event => jump(event.currentTarget, position + 1)}>{position < 0 ? m.first : m.next}</button>
      <span role="status" className={replay.meta}>{hits[Math.max(0, position)]?.description}</span>
    </>}
  </div>;
}
