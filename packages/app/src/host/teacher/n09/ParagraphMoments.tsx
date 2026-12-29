"use client";

import { useMemo, useState } from "react";
import type { ReplayPlayer } from "@/client/replay-record/replay-player";
import { displayMessages as d } from "./display.messages.hr";
import { paragraphMoments } from "./paragraph-moments";
import { paragraphMomentMessages as m } from "./paragraph-moments.messages.hr";
import styles from "./SentenceTrail.module.css";

type Player = Extract<ReplayPlayer, { ok: true }>;
type Jump = (index: number) => void;

function Row({ label, indices, onJump }: { label: string; indices: readonly number[]; onJump: Jump }) {
  const [picked, setPicked] = useState<number | null>(null);
  const index = picked !== null && indices.includes(picked) ? picked : indices[0];
  if (index === undefined) return null;
  return <div role="group" aria-label={label}>
    <b>{label}</b>
    <select aria-label={label} value={index} onChange={event => setPicked(Number(event.currentTarget.value))}>
      {indices.map(i => <option key={i} value={i}>{d.paragraphChange(i)}</option>)}
    </select>
    <button type="button" onClick={() => onJump(index)}>{d.sentenceJump(index)}</button>
  </div>;
}

export function ParagraphMoments({ player, id, text, at, onJump }: {
  player: Player; id: string; text: string; at: number; onJump: Jump;
}) {
  const [selected, setSelected] = useState<Player | null>(null);
  const open = selected === player;
  const moments = useMemo(() => open ? paragraphMoments(player, id, text, at) : null, [open, player, id, text, at]);
  return <div className={styles.trail} data-paragraph-moments="">
    <button type="button" aria-expanded={open} onClick={() => setSelected(open ? null : player)}>{m.title}</button>
    {open && (moments ? <>
      <p role="note">{m.note}</p>
      <div role="group" aria-label={m.title}>
        {moments.previous && <p className="nema"><b>{m.before}</b> {d.paragraphChange(moments.previous.index)}<br />{moments.previous.text}</p>}
        <p><b>{m.current}</b> {d.paragraphChange(moments.current.index)}<br />{moments.current.text}</p>
        {moments.next && <p className="nema"><b>{m.after}</b> {d.paragraphChange(moments.next.index)}<br />{moments.next.text}</p>}
      </div>
      <Row label={m.citations} indices={moments.citations} onJump={onJump} />
      <Row label={m.revisions} indices={moments.revisions} onJump={onJump} />
    </> : <p role="status">{m.unavailable}</p>)}
  </div>;
}
