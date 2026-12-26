"use client";

import { useId, useMemo, useState } from "react";
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import type { ReplaySender, ReplaySenders } from "@/client/replay-senders";
import replay from "@/components/replay/ReplayView.module.css";
import styles from "./Replay.module.css";
import { senderFilterMessages as m } from "./sender-filter.messages.hr";

type Name = ReplaySender["name"];
type Props = {
  player: Extract<ReplayPlayer, { ok: true }>;
  senders: ReplaySenders | null | undefined;
  shownOf: (rawIndex: number) => number;
  onOpen: (button: HTMLButtonElement, shownIndex: number) => void;
};
type Hit = { at: number; description: string };
type Person = { label: string; surname: string; hits: Hit[] };

function describe(change: ReplayPlayerChange): string {
  return change.suggestion ? m.suggestion : change.restore ? m.restore
    : change.resolution ? m.conflict : m.kind[change.kind];
}

// Only the verified player's steps can introduce names. A sender's name object
// is shared across their sessions. Two objects with the same label are ambiguous.
function choices(player: Props["player"], senders: Props["senders"], shownOf: Props["shownOf"]) {
  if (!senders || player.end !== "complete") return null;
  const people = new Map<Name, Person>();
  const seen = new Set<string>();
  const ambiguous = new Set<string>();
  const groups = new Map<number, { name: Name | null; change: ReplayPlayerChange }>();
  const key = (label: string) => label.normalize("NFKC").toLocaleLowerCase("hr");
  for (const entry of player.entries) {
    if (entry.entry !== "change") continue;
    const { change } = entry;
    const sender = senders.senderAt(change.segment);
    if (!sender) return null;
    const { name } = sender;
    if (!people.has(name)) {
      const surname = name.familyName?.trim() ?? "";
      const given = name.givenName?.trim() ?? "";
      const label = given && surname ? (given + " " + surname).replace(/\s+/gu, " ") : "";
      if (seen.has(key(label)) || /\p{Cf}/u.test(label)) ambiguous.add(key(label));
      seen.add(key(label));
      people.set(name, { label, surname, hits: [] });
    }
    const at = shownOf(change.index);
    const group = groups.get(at);
    if (!group) groups.set(at, { name, change });
    else if (group.name !== name) group.name = null;
  }
  let limited = false;
  for (const [at, group] of groups) {
    const person = group.name && people.get(group.name);
    if (!person?.label || ambiguous.has(key(person.label))) { limited = true; continue; }
    person.hits.push({ at, description: describe(group.change) });
  }
  const options = [...people.values()].filter(p => p.hits.length)
    .sort((a, b) => a.surname.localeCompare(b.surname, "hr") || a.label.localeCompare(b.label, "hr"));
  return options.length > 1 ? { options, limited } : null;
}

export function SenderFilter({ player, senders, shownOf, onOpen }: Props) {
  const menu = useMemo(() => choices(player, senders, shownOf), [player, senders, shownOf]);
  const [picked, setPicked] = useState<{ person: Person; position: number } | null>(null);
  const id = useId();
  if (!menu) return null;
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
    <p id={id + "-note"} className={replay.meta}>{m.notice}{menu.limited && " " + m.limited}</p>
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
