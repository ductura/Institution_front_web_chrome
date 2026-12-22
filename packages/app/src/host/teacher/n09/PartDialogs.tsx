"use client";

// Two small dialogs of the replay (REPRODUKCIJA-IZGLED-2): which part plays over again, and the link to a change for a
// browser that did not let the page copy it.
import { useEffect, useRef, useState } from "react";

import { DisplayDialog } from "./DisplayDialog";
import { trackMessages as tm } from "./messages.hr";
import type { SessionSpan } from "./model";
import type { Loop } from "./SessionBar";
import css from "./Settings.module.css";

const same = (a: Loop | null, b: Loop | null) => a?.from === b?.from && a?.to === b?.to;

export function RepeatDialog({ loop, here, session, total, onSet, onClose }: {
  loop: Loop | null;
  /** The change (as the list groups it) and the session the replay stands in, or null before the first change. */
  here: Loop | null; session: SessionSpan | null; total: number;
  onSet: (loop: Loop | null) => void; onClose: () => void;
}) {
  const own = session === null ? null : { from: session.first, to: session.last };
  const [from, setFrom] = useState(String(loop?.from ?? here?.from ?? 1));
  const [to, setTo] = useState(String(loop?.to ?? here?.to ?? total));
  const [wrong, setWrong] = useState(false);
  const set = () => {
    const range = { from: Number(from), to: Number(to) };
    const ok = [range.from, range.to].every((v) => Number.isInteger(v) && v >= 1 && v <= total) && range.from <= range.to;
    setWrong(!ok);
    if (ok) onSet(range);
  };
  return (
    <DisplayDialog id="rp-repeat" title={tm.repeatTitle} onClose={onClose}>
      <div className={css.list}>
        <button type="button" className={css.act} aria-pressed={loop === null} onClick={() => onSet(null)}>{tm.repeatNone}</button>
        <button type="button" className={css.act} disabled={here === null} aria-pressed={loop !== null && same(loop, here)} onClick={() => onSet(here)}>{tm.repeatChange}</button>
        {session !== null && <button type="button" className={css.act} aria-pressed={same(loop, own)} onClick={() => onSet(own)}>{tm.repeatSession(session.number)}</button>}
        <div className={css.row} role="group" aria-label={tm.repeatRange}
          onKeyDown={(e) => { if (e.key === "Enter" && e.target instanceof HTMLInputElement) { e.preventDefault(); set(); } }}>
          <span>{tm.repeatRange}</span>
          <span className={css.range}>
            <label>{tm.repeatFrom}<input type="number" inputMode="numeric" min={1} max={total} value={from} aria-invalid={wrong} aria-describedby={wrong ? "rp-repeat-error" : undefined} onChange={(e) => setFrom(e.currentTarget.value)} /></label>
            <label>{tm.repeatTo}<input type="number" inputMode="numeric" min={1} max={total} value={to} aria-invalid={wrong} aria-describedby={wrong ? "rp-repeat-error" : undefined} onChange={(e) => setTo(e.currentTarget.value)} /></label>
            <button type="button" onClick={set}>{tm.repeatSet}</button>
          </span>
        </div>
        {wrong && <p id="rp-repeat-error" className={css.error} role="alert">{tm.repeatInvalid(total)}</p>}
      </div>
    </DisplayDialog>
  );
}

export function LinkDialog({ href, onClose }: { href: string; onClose: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => { field.current?.select(); }, []);
  return (
    <DisplayDialog id="rp-link" title={tm.copyTitle} onClose={onClose}>
      <p id="rp-link-note" className={css.note}>{tm.copyNote}</p>
      <input ref={field} className={css.link} readOnly value={href} aria-label={tm.copyTitle} aria-describedby="rp-link-note" onFocus={(e) => e.currentTarget.select()} />
    </DisplayDialog>
  );
}
