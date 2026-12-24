"use client";

// "Postavke", copied from the approved prototype (`PR.postavke`), and the one row it does not have: "Ostalo" (Daniel, 22 Dec
// 2026). It opens a second dialog with what the prototype has no place for, so nothing the replay could do before is lost.
import type { SheetTheme } from "@/lib/ui/sheet-theme";

import { ZOOMS, type Zoom } from "./display";
import { displayMessages as d } from "./display.messages.hr";
import { n09Messages as m, trackMessages as tm } from "./messages.hr";
import { BAR_SPEEDS, MODES, SPEEDS, parseSpeed, speedLabel, type PlaybackMode, type Speed } from "./model";
import { Check, Choice, Post, ReplayDialog } from "./ReplayDialog";

export type SettingsProps = {
  /** The whole title of the work: the bar shows two lines of it, and on a phone none. */
  work: string | null;
  /** The same speed as the bar's; on a phone it is only here. */
  speed: Speed; onSpeed: (speed: Speed) => void;
  /** Without `onMode` (the quick review keeps its own pace) the row is left out. */
  mode: PlaybackMode; onMode: ((mode: PlaybackMode) => void) | null;
  pauseAtMarks: boolean; onPauseAtMarks: (on: boolean) => void;
  /** Null when the record has no session to narrow the track to. */
  alone: boolean | null; onAlone: (on: boolean) => void;
  repeat: string; onRepeat: (() => void) | null;
  /** Null when the track has no rows of sessions under it. */
  lanesOpen: boolean | null; onLanes: () => void;
  onLook: () => void; onMore: () => void; onClose: () => void;
};

export function SettingsDialog(p: SettingsProps) {
  return (
    <ReplayDialog id="rp-settings" title={m.options} onClose={p.onClose}>
      {p.work !== null && <Post label={tm.workTitle}><p className="nasrada">{p.work}</p></Post>}
      <Post label={m.speed}><Choice label={m.speed} value={p.speed} options={BAR_SPEEDS.map((s) => [s as Speed, speedLabel(s)] as const)} onPick={p.onSpeed} /></Post>
      {p.onMode !== null && <Post label={tm.mode}><Choice label={tm.mode} value={p.mode} options={MODES.map((v) => [v, m.modes[v]] as const)} onPick={p.onMode} /></Post>}
      <Check label={m.pauseAtMarks} checked={p.pauseAtMarks} onChange={p.onPauseAtMarks} />
      {p.alone !== null && <Post label={tm.trackTitle}><Choice label={tm.trackTitle} value={p.alone ? "one" : "all"} options={[["all", tm.trackWhole], ["one", tm.trackSession]]} onPick={(v) => p.onAlone(v === "one")} /></Post>}
      {p.onRepeat !== null && <Post label={tm.repeatTitle} note={p.repeat}><button type="button" className="q" aria-label={`${tm.repeatTitle}, ${tm.repeatChoose}`} onClick={p.onRepeat}>{tm.repeatChoose}</button></Post>}
      {p.lanesOpen !== null && <Post className="samomob" label={tm.lanes} note={tm.lanesNote}><button type="button" className="q" aria-label={p.lanesOpen ? tm.lanesClose : tm.lanesOpen} onClick={p.onLanes}>{p.lanesOpen ? tm.hide : tm.show}</button></Post>}
      <Post label={tm.look} note={tm.lookNote}><button type="button" className="q" aria-label={`${tm.look}, ${tm.open}`} onClick={p.onLook}>{tm.open}</button></Post>
      <Post className="tipke" label={tm.keys} note={tm.keysNote}><span>{tm.keysList.map((k, i) => <span key={k}>{i > 0 && " "}<kbd>{k}</kbd></span>)}</span></Post>
      <Post label={tm.more} note={tm.moreNote}><button type="button" className="q" aria-label={`${tm.more}, ${tm.open}`} onClick={p.onMore}>{tm.open}</button></Post>
    </ReplayDialog>
  );
}

export type MoreProps = {
  speed: Speed; onSpeed: (speed: Speed) => void;
  /** Null for a work with one session: there is nothing to pause between. */
  pauseBetween: boolean | null; onPauseBetween: (on: boolean) => void;
  sheet: SheetTheme; onSheet: (sheet: SheetTheme) => void; zoom: Zoom; onZoom: (zoom: Zoom) => void; tint: boolean; onTint: (on: boolean) => void;
  /** Plays the session the replay stands in alone; null when there is none. */
  session: { number: number; playing: boolean } | null; onSession: () => void;
  onPrevious: (() => void) | null; onNext: (() => void) | null; onRestart: (() => void) | null;
  /** In the comparison: keeps the version on the left (or lets it go); null when the window does not compare. */
  pin: { held: boolean } | null; onPin: () => void;
  onLegend: () => void; onHelp: () => void; onClose: () => void;
};

export function MoreDialog(p: MoreProps) {
  const act = (label: string, does: (() => void) | null, word: string) => (
    <Post label={label}><button type="button" className="q" aria-label={`${label}, ${word}`} disabled={does === null} onClick={does ?? undefined}>{word}</button></Post>
  );
  return (
    <ReplayDialog id="rp-more-settings" title={tm.more} onClose={p.onClose}>
      <label className="post"><span>{tm.allSpeeds}</span>
        <select value={p.speed} onChange={(e) => p.onSpeed(parseSpeed(e.currentTarget.value))}>
          {SPEEDS.map((s) => <option key={s} value={s}>{speedLabel(s)}</option>)}
        </select>
      </label>
      {p.pauseBetween !== null && <Check label={m.pauseBetweenSessions} checked={p.pauseBetween} onChange={p.onPauseBetween} />}
      <Post label={d.lookSheet}><Choice label={d.lookSheet} value={p.sheet} options={[["light", d.lookSheetLight], ["dark", d.lookSheetDark]]} onPick={p.onSheet} /></Post>
      <Post label={d.lookSize}><Choice label={d.lookSize} value={p.zoom} options={ZOOMS.map((z) => [z, d.lookPercent(z)] as const)} onPick={p.onZoom} /></Post>
      <Check label={d.tint} checked={p.tint} onChange={p.onTint} />
      {p.session !== null && act(p.session.playing ? m.laneStop(p.session.number) : m.lanePlay(p.session.number), p.onSession, p.session.playing ? m.stop : m.play)}
      {act(m.prevMarked, p.onPrevious, tm.go)}
      {act(m.nextMarked, p.onNext, tm.go)}
      {act(m.restart, p.onRestart, m.play)}
      {p.pin !== null && act("Verzija za usporedbu", p.onPin, p.pin.held ? "Otpusti" : "Zadrži")}
      {act(m.popLegend, p.onLegend, tm.open)}
      {act(tm.help, p.onHelp, tm.open)}
    </ReplayDialog>
  );
}