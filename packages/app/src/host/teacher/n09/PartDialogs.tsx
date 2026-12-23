"use client";

// Three small dialogs of the replay, copied from the approved prototype (`PR.opseg`, `PR.petlja`, `PR.veza`): what is replayed,
// which part plays over again, and the link to a change for a browser that did not let the page copy it.
import { useEffect, useRef, useState } from "react";

import { KindIcon, type KindIconName } from "./KindIcon";
import { trackMessages as tm } from "./messages.hr";
import type { SessionSpan } from "./model";
import { ReplayDialog } from "./ReplayDialog";
import type { Loop } from "./SessionBar";

const same = (a: Loop | null, b: Loop | null) => a?.from === b?.from && a?.to === b?.to;

/** A row of a list in a dialog: the one chosen has the check mark in place of its icon. */
function Pick({ on, icon, label, note, disabled = false, onPick }: { on: boolean; icon: KindIconName; label: string; note?: string; disabled?: boolean; onPick: () => void }) {
  return (
    <li className={on ? "tu" : undefined}>
      <button type="button" className="red" aria-pressed={on} disabled={disabled} onClick={onPick}>
        <span className="ik"><KindIcon name={on ? "check" : icon} /></span><b>{label}</b>{note !== undefined && <small>{note}</small>}
      </button>
    </li>
  );
}

export type ScopeChoice = { value: string; label: string; note?: string; icon: KindIconName };

export function ScopeDialog({ value, choices, onPick, onClose }: { value: string; choices: readonly ScopeChoice[]; onPick: (value: string) => void; onClose: () => void }) {
  return (
    <ReplayDialog id="rp-scope" title={tm.scopeTitle} onClose={onClose}>
      <ul className="popis">
        {choices.map((c) => <Pick key={c.value} on={c.value === value} icon={c.icon} label={c.label} {...(c.note === undefined ? {} : { note: c.note })} onPick={() => onPick(c.value)} />)}
      </ul>
    </ReplayDialog>
  );
}

export function RepeatDialog({ loop, here, session, total, onSet, onClose }: {
  loop: Loop | null;
  /** The change (as the list groups it) and the session the replay stands in, or null before the first change. */
  here: Loop | null; session: SessionSpan | null; total: number;
  onSet: (loop: Loop | null) => void; onClose: () => void;
}) {
  const own = session === null ? null : { from: session.first, to: session.last };
  const [from, setFrom] = useState(String(loop?.from ?? here?.from ?? 1));
  const [to, setTo] = useState(String(loop?.to ?? Math.min(total, (here?.from ?? 1) + 3)));
  const [wrong, setWrong] = useState(false);
  const set = () => {
    const range = { from: Number(from), to: Number(to) };
    const ok = [range.from, range.to].every((v) => Number.isInteger(v) && v >= 1 && v <= total) && range.from <= range.to;
    setWrong(!ok);
    if (ok) onSet(range);
  };
  const field = (label: string, value: string, change: (value: string) => void) => (
    <input type="number" inputMode="numeric" min={1} max={total} value={value} aria-label={label} aria-invalid={wrong}
      aria-describedby={wrong ? "rp-repeat-error" : undefined} onChange={(e) => change(e.currentTarget.value)} />
  );
  return (
    <ReplayDialog id="rp-repeat" title={tm.repeatTitle} onClose={onClose}>
      <ul className="popis">
        <Pick on={loop === null} icon="repeat" label={tm.repeatNone} onPick={() => onSet(null)} />
        <Pick on={loop !== null && same(loop, here)} icon="repeat" label={tm.repeatChange} disabled={here === null} onPick={() => onSet(here)} />
        {session !== null && <Pick on={loop !== null && same(loop, own)} icon="repeat" label={tm.repeatSession(session.number)} onPick={() => onSet(own)} />}
      </ul>
      <div className="post" role="group" aria-label={tm.repeatRange}
        onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); set(); } }}>
        <span>{tm.repeatRange}</span>
        <span className="oddo">
          {field(tm.repeatFrom, from, setFrom)}
          {field(tm.repeatTo, to, setTo)}
          <button type="button" className="q" onClick={set}>{tm.repeatSet}</button>
        </span>
      </div>
      {wrong && <p id="rp-repeat-error" className="nema" role="alert">{tm.repeatInvalid(total)}</p>}
    </ReplayDialog>
  );
}

export function LinkDialog({ href, onClose }: { href: string; onClose: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { field.current?.select(); }, []);
  return (
    <ReplayDialog id="rp-link" title={tm.copyTitle} initialFocus={field} onClose={onClose}>
      <input ref={field} type="text" readOnly value={href} aria-label={tm.copyTitle} aria-description={tm.copyNote} onFocus={(e) => e.currentTarget.select()} />
    </ReplayDialog>
  );
}