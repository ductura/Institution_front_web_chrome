import { useEffect, useId, useMemo, useState, useRef } from "react";
import type { ReplayPlayer, ReplayPlayerChange } from "@/client/replay-record/replay-player";
import { changeSourceLabel } from "@/components/replay/replay-view";
import { Arrival } from "./EventFacts";
import { n09Messages } from "./messages.hr";
import css from "./StepComparison.module.css";

type Player = Extract<ReplayPlayer, { ok: true }>;
type Props = {
  record: Player;
  current: () => boolean;
  shownOf: (step: number) => number;
  onOpen: (button: HTMLButtonElement, shown: number) => void;
};
const kind = { insert: "Dodavanje", delete: "Brisanje", replace: "Zamjena", format: "Oblikovanje", structure: "Promjena strukture" };
const unknown = "Redoslijed pisanja nije poznat.";
type Pair = readonly [number, number];

// R-77 / R-89. A position in the verified player identifies the step. Sequence can
// restart after a gap, and a displayed change can combine several original steps.
export function StepComparison({ record, current, shownOf, onOpen }: Props) {
  const hint = useId();
  const [scope, setScope] = useState({ record, current, generation: 0 });
  const [pair, setPair] = useState<Pair | null | undefined>(undefined);
  const allowed = current();
  if (scope.record !== record || scope.current !== current) {
    setScope({ record, current, generation: scope.generation + 1 });
    setPair(undefined);
  }
  if (!allowed && pair !== undefined) setPair(undefined);
  useEffect(() => {
    const check = () => {
      if (current()) return;
      setPair(undefined);
      // The one-step explanation can be visible even when no pair was chosen.
      setScope(previous => ({ ...previous, generation: previous.generation + 1 }));
    };
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [current]);
  const first = useRef<HTMLInputElement>(null), second = useRef<HTMLInputElement>(null);
  const compare = () => {
    if (!current()) return setPair(undefined);
    const a = first.current?.valueAsNumber ?? NaN, b = second.current?.valueAsNumber ?? NaN;
    const valid = (i: number) => Number.isSafeInteger(i) && i > 0 && i <= record.total;
    setPair(valid(a) && valid(b) && a !== b ? [a, b] : null);
  };
  const selected = useMemo(() => {
    if (!pair || !allowed || scope.record !== record || scope.current !== current) return null;
    const entry = (index: number) => record.entries.find(e => e.entry === "change" && e.change.index === index);
    const a = entry(pair[0]), b = entry(pair[1]);
    if (a?.entry !== "change" || b?.entry !== "change") return null;
    const between = (i: number) => i > Math.min(...pair) && i <= Math.max(...pair);
    const gap = record.entries.some(e => e.entry === "gap" && between(e.beforeIndex));
    const reported = record.entries.some(e => e.entry === "change" && e.change.stepsNotReceived && between(e.change.index));
    return { a: a.change, b: b.change, gap, reported };
  }, [pair, allowed, record, scope, current]);
  if (!allowed || record.total === 0) return null;
  // Count original steps, not displayed groups or writing sessions. A gap or a
  // report of missing steps already has a separate explanation in the replay.
  if (record.total === 1) {
    const only = record.entries[0];
    if (record.end !== "complete" || record.entries.length !== 1 || only?.entry !== "change"
      || only.change.index !== 1 || only.change.stepsNotReceived) return null;
    return <p role="note" className={css.comparison} data-step-comparison="insufficient">{n09Messages.singleStep}</p>;
  }
  const card = (change: ReplayPlayerChange) => {
    const { index, segment, suggestion, resolution, arrival } = change;
    const shown = shownOf(index);
    return <article aria-label={`Korak ${index}`}>
      <h3>Korak {index}, {kind[change.kind]}</h3>
      <p>{changeSourceLabel(change)}</p>
      {suggestion && <p>Prijedlog je primijenjen na verziju {suggestion.beforeRevision}.</p>}
      {resolution && <p>Pri razrješenju sukoba zadržan je lokalni tekst započet od verzije {resolution.conflictBaseRevision}.</p>}
      <p>Odsječak {segment + 1}. {arrival ? <Arrival arrival={arrival} /> : "Vrijeme primitka nije dostupno."}</p>
      <button type="button" aria-label={`Otvori promjenu ${shown} za korak ${index}`} onClick={e => {
        if (current()) onOpen(e.currentTarget, shown);
        else setPair(undefined);
      }}>Otvori promjenu {shown}</button>
    </article>;
  };
  return <details key={scope.generation} className={css.comparison}>
    <summary>Usporedi dva koraka zapisa</summary>
    <p id={hint}>Unesi dva različita broja od 1 do {record.total}. Jedna prikazana promjena može obuhvatiti više koraka.</p>
    <div className={css.controls} role="group" aria-describedby={hint} onInput={() => setPair(undefined)} onKeyDown={e => {
      if (e.key === "Enter" && e.target instanceof HTMLInputElement && !e.nativeEvent.isComposing) {
        e.preventDefault();
        compare();
      }
    }}>
      <label>Prvi odabir<input type="number" min={1} max={record.total} ref={first} name="first" required aria-describedby={hint} /></label>
      <label>Drugi odabir<input type="number" min={1} max={record.total} ref={second} name="second" required aria-describedby={hint} /></label>
      <button type="button" onClick={compare}>Usporedi korake</button>
    </div>
    <div role="status">{pair === null ? "Odaberi dva različita koraka." :
      selected && <>
        <p>Koraci {selected.a.index} i {selected.b.index} prikazani su redom odabira. {unknown}</p>
        {selected.gap && <p>Između koraka nedostaje dio zapisa.</p>}
        {selected.reported && <p>Uređaj je prijavio da neki raniji koraci nisu primljeni.</p>}
        {(selected.gap || selected.reported) && <p>{n09Messages.gapCause}</p>}
        {selected.a.segment === selected.b.segment && <p>Oba su koraka iz istog odsječka. Vrijeme se odnosi na cijeli odsječak.</p>}
        <div className={css.pair}>{card(selected.a)}{card(selected.b)}</div>
      </>}</div>
  </details>;
}
