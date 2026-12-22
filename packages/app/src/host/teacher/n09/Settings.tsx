"use client";

// The settings of the replay (REPRODUKCIJA-IZGLED-2): one row for each choice, the words on the left and the control on the
// right. The colours of the frame are the app's own, so "Izgled" opens the app's panel and nothing here repeats it.
import type { ReactNode } from "react";

import type { SheetTheme } from "@/lib/ui/sheet-theme";

import { ZOOMS, type Zoom } from "./display";
import { displayMessages as d } from "./display.messages.hr";
import { n09Messages as m, trackMessages as tm } from "./messages.hr";
import { MODES, SPEEDS, parseSpeed, speedLabel, type PlaybackMode, type Speed } from "./model";
import css from "./Settings.module.css";

function Pick<T extends string | number>({ label, value, options, onPick }: { label: string; value: T; options: readonly (readonly [T, string])[]; onPick: (value: T) => void }) {
  return (
    <div className={css.row} role="group" aria-label={label}>
      <span>{label}</span>
      <span className={css.picks}>
        {options.map(([key, text]) => <button key={key} type="button" aria-pressed={key === value} onClick={() => onPick(key)}>{text}</button>)}
      </span>
    </div>
  );
}

const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className={css.row}><span>{label}</span>{children}</div>;

export type SettingsProps = {
  /** The same speed as the bar's; on a phone it is only here. */
  speed: Speed; onSpeed: (speed: Speed) => void;
  mode: PlaybackMode; onMode: ((mode: PlaybackMode) => void) | null;
  pauseAtMarks: boolean; onPauseAtMarks: (on: boolean) => void;
  /** Null for a work with one session: there is nothing to pause between. */
  pauseBetween: boolean | null; onPauseBetween: (on: boolean) => void;
  /** Null when the record has no session to narrow the track to. */
  alone: boolean | null; onAlone: (on: boolean) => void;
  repeat: string; onRepeat: (() => void) | null;
  /** Null when the track has no rows of sessions under it. */
  lanesOpen: boolean | null; onLanes: () => void;
  sheet: SheetTheme; onSheet: (sheet: SheetTheme) => void; zoom: Zoom; onZoom: (zoom: Zoom) => void; tint: boolean; onTint: (on: boolean) => void;
  onPrevious: (() => void) | null; onNext: (() => void) | null; onRestart: (() => void) | null;
  onLook: () => void; onLegend: () => void; onHelp: () => void;
};

export function Settings(p: SettingsProps) {
  return (
    <div className={css.list}>
      <label className={css.row}><span>{m.speed}</span>
        <select aria-label={m.speed} value={p.speed} onChange={(e) => p.onSpeed(parseSpeed(e.currentTarget.value))}>
          {SPEEDS.map((s) => <option key={s} value={s}>{speedLabel(s)}</option>)}
        </select>
      </label>
      <label className={css.row}><span>{m.pauseAtMarks}</span><input type="checkbox" role="switch" aria-label={m.pauseAtMarks} checked={p.pauseAtMarks} onChange={(e) => p.onPauseAtMarks(e.currentTarget.checked)} /></label>
      {p.pauseBetween !== null && <label className={css.row}><span>{m.pauseBetweenSessions}</span><input type="checkbox" role="switch" aria-label={m.pauseBetweenSessions} checked={p.pauseBetween} onChange={(e) => p.onPauseBetween(e.currentTarget.checked)} /></label>}
      {p.onMode && (
        <label className={css.row}><span>{m.mode}</span>
          <select aria-label={m.mode} aria-describedby="rp-mode-note" value={p.mode} onChange={(e) => p.onMode?.(MODES.find((v) => v === e.currentTarget.value) ?? "smart")}>
            {MODES.map((v) => <option key={v} value={v}>{m.modes[v]}</option>)}
          </select>
        </label>
      )}
      {p.onMode && <p id="rp-mode-note" className={css.note}>{m.timing}</p>}
      {p.alone !== null && <Pick label={tm.trackTitle} value={p.alone ? "one" : "all"} options={[["all", tm.trackWhole], ["one", tm.trackSession]]} onPick={(v) => p.onAlone(v === "one")} />}
      {p.onRepeat && <Row label={tm.repeatTitle}><button type="button" onClick={p.onRepeat}>{p.repeat}</button></Row>}
      {p.lanesOpen !== null && <Row label={tm.lanes}><button type="button" aria-expanded={p.lanesOpen} onClick={p.onLanes}>{p.lanesOpen ? tm.hide : tm.show}</button></Row>}
      <Pick label={d.lookSheet} value={p.sheet} options={[["light", d.lookSheetLight], ["dark", d.lookSheetDark]]} onPick={p.onSheet} />
      <Pick label={d.lookSize} value={p.zoom} options={ZOOMS.map((z) => [z, d.lookPercent(z)] as const)} onPick={p.onZoom} />
      <label className={css.row}><span>{d.tint}</span><input type="checkbox" role="switch" aria-label={d.tint} checked={p.tint} onChange={(e) => p.onTint(e.currentTarget.checked)} /></label>
      <Row label={tm.look}><button type="button" aria-label={`${tm.look}, ${tm.open}`} onClick={p.onLook}>{tm.open}</button></Row>
      <button type="button" className={css.act} disabled={p.onPrevious === null} onClick={p.onPrevious ?? undefined}>{m.prevMarked}</button>
      <button type="button" className={css.act} disabled={p.onNext === null} onClick={p.onNext ?? undefined}>{m.nextMarked}</button>
      <button type="button" className={css.act} disabled={p.onRestart === null} onClick={p.onRestart ?? undefined}>{m.restart}</button>
      <button type="button" className={css.act} onClick={p.onLegend}>{m.popLegend}</button>
      <button type="button" className={css.act} onClick={p.onHelp}>{tm.help}</button>
    </div>
  );
}
