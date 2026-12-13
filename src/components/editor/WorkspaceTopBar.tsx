"use client";

import { createContext, useContext, useEffect, useState, type MouseEvent, type ReactNode } from "react";

import { DucturaMark } from "@ductura/ui";

import { useOnline } from "../../client/online-status";
import { formatDateTimeHr } from "../../lib/i18n/hr";
import { messagesHr as t } from "../../lib/i18n/messages.hr";
import { appHref } from "../shell/nav";
import type { SheetTheme } from "../../lib/ui/sheet-theme";
import { setSheetTheme, useSheetTheme } from "../shell/useSheetTheme";
import { requestSubmitDialog } from "./commands/submit-dialog-event";
import { requestFocusMode } from "./layout-prefs/focus-mode";
import { useSaveChip, type SaveChip } from "./save-chip";
import { beforeCountText } from "./submission-rehearsal/declaration-gate";
import { rehearsalMessagesHr as rehearsal } from "./submission-rehearsal/messages.hr";

import styles from "./WorkspaceTopBar.module.css";

export type WorkspaceTopBarProps = {
  readonly assignmentId: string;
  /** EDI-R02: the prefix the app is served under (/aplikacija or /aplikacija); "" when it is served at the root. */
  readonly base?: string;
  /** The assignment's title, or null when the read could not give it. */
  readonly title: string | null;
  /** The line under the title ("Uvod u znanstveno pisanje, Esej, rok 30. studenoga 2026. u 23:59"), or null when it is not known. */
  readonly subtitle?: string | null;
  /** ED-TRAKA-GORE: in the one top bar, the course and kind without the deadline ("Uvod u znanstveno pisanje, Esej"). */
  readonly context?: string | null;
  /** ED-TRAKA-GORE: the deadline (ISO) the one top bar shows whole, on its own line. */
  readonly dueAt?: string | null;
  /** The moment the deadline is measured against (ms); the clock when absent. For tests. */
  readonly now?: number;
  /** A work that is read only has no "Predaja rada" (the prototype hides it). */
  readonly readOnly?: boolean;
  /** The work cannot be opened (greška, učitavanje): "Predaja rada" stays but does nothing. */
  readonly inert?: boolean;
  /**
   * WEB-NUZ-PREDAJA-1 (P-17): a hook of the host that counts what is left before the submission
   * (the rehearsal's "Što još fali"); null while it cannot say. Constant for the bar's life.
   */
  readonly useBeforeCount?: () => number | null;
  /**
   * No longer changes anything: the prototype's bar (index.html `.top` + nf2.js `.nf2h`) always has the sheet colour and
   * "Predaja rada" (3 Dec 2026, piksel po piksel); the prop stays so the callers keep compiling.
   */
  readonly compact?: boolean;
};

/**
 * What the shell puts between the title and the actions (the view switch
 * "Pisanje / Kako vidi nastavnik", prototype `.seg`). The host provides it; without a
 * provider the bar has nothing there.
 */
export const TopBarSlot = createContext<ReactNode>(null);

/** The shell's buttons at the start of the prototype's `.nf2h` group: "Povijest" and "Prečaci" (before the sheet colour). */
export const TopBarToolsSlot = createContext<ReactNode>(null);

/** What the shell puts after "Predaja rada": the app's own layout menu (the prototype has no such control). */
export const TopBarEndSlot = createContext<ReactNode>(null);

/**
 * ED-TRAKA-GORE (Daniel 12. 12.): the student's editing tools, given by the workspace layout. With them the bar is the
 * one calm top bar: the mark and the title with the whole deadline on the left, the tools in the middle, Fokus and
 * "Predaja rada" on the right. Povijest, Prečaci, the sheet's colour and the view switch are then in the menus.
 */
export const TopBarCenterSlot = createContext<ReactNode>(null);

/** ED-DIZ (gornja traka): 16 px line icons beside the bar's words; the word stays, the icon is decoration. */
const ICONS = {
  history: <><path d="M3.5 8a4.5 4.5 0 1 0 1.3-3.2" /><path d="M3.5 2.5v2.5H6" /><path d="M8 5.5V8l1.8 1.2" /></>,
  keys: <><rect x="1.75" y="4" width="12.5" height="8" rx="1.5" /><path d="M4.5 6.75h.01M7 6.75h.01M9.5 6.75h.01M12 6.75h.01M5 9.5h6" /></>,
  sun: <><circle cx="8" cy="8" r="2.75" /><path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1 1M11.4 11.4l1 1M3.6 12.4l1-1M11.4 4.6l1-1" /></>,
  moon: <path d="M13 9.6A5.25 5.25 0 0 1 6.4 3a5.25 5.25 0 1 0 6.6 6.6Z" />,
} as const;

export type TopBarIcon = keyof typeof ICONS;

function Icon({ name }: { name: TopBarIcon }) {
  return (
    <svg className={styles.icon} viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.4"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{ICONS[name]}</svg>
  );
}

/** The prototype's `.btn.sm.nf2-opt` for the shell's buttons in the bar (hidden up to 1050 px, like the prototype's). */
export function TopBarButton({ onClick, title, icon, children }: { onClick: () => void; title: string; icon?: TopBarIcon; children: ReactNode }) {
  return (
    <button type="button" className={`${styles.btn} ${styles.opt}${icon ? ` ${styles.iconBtn}` : ""}`} title={title} onClick={onClick}>
      {icon ? <><Icon name={icon} /><span className={styles.word}>{children}</span></> : children}
    </button>
  );
}

const OFFLINE_NOTE = "radni-prostor-bez-mreze";

/**
 * The top bar as it renders for one network state and sheet theme (VIZ-E1,
 * prototype `.top`, INVENTAR-editor §1.2): the mark "Ductura" (it leads to
 * "Moji zadaci"), the title with its course line as a pill, the shell's view
 * switch, one switch that names the sheet it would show ("Bijeli list" on the
 * dark sheet, "Tamni list" on the white one; `aria-pressed` is true while the
 * sheet is white) and "Predaja rada". "Predaja rada" opens the submission
 * screen; it does not submit. Without a network it is a disabled button with
 * the reason beside it, never a link that fails.
 */
export function WorkspaceTopBarView({
  assignmentId,
  base = "",
  title,
  subtitle = null,
  context = null,
  dueAt = null,
  now,
  readOnly = false,
  inert = false,
  online,
  theme,
  onTheme,
  before = null,
  saved = null,
}: Omit<WorkspaceTopBarProps, "useBeforeCount"> & { online: boolean; theme: SheetTheme; onTheme: (theme: SheetTheme) => void; before?: number | null; saved?: SaveChip | null }) {
  const light = theme === "light";
  const slot = useContext(TopBarSlot);
  const tools = useContext(TopBarToolsSlot);
  const end = useContext(TopBarEndSlot);
  const center = useContext(TopBarCenterSlot);
  if (center !== null) {
    return (
      <header className={`${styles.bar} ${styles.one}`} aria-label={t.workspace.barLabel} data-one-bar="">
        <span className={styles.lead}>
          <a className={styles.mark} href={appHref(base, "/student/moji-zadaci")} title={t.workspace.backToAssignments} aria-label={`Ductura: ${t.workspace.backToAssignments.replace("← ", "")}`}>
            <DucturaMark className={styles.markIcon} /><span className={styles.wordmark} aria-hidden="true">Ductura</span>
          </a>
          <span className={styles.named}>
            <span className={styles.titleRow}>
              {/* No save dot beside the title (Daniel 12. 12.): the status line at the foot says how the work is saved. */}
              <span className={styles.title} title={[title, context].filter(Boolean).join(", ") || undefined}>{title ?? t.workspace.title}</span>
            </span>
            {dueAt ? <DueLine iso={dueAt} now={now} /> : subtitle ? <span className={styles.meta} title={subtitle}><Deadline text={subtitle} /></span> : null}
          </span>
        </span>
        <div className={styles.center}>{center}</div>
        <div className={styles.group}>
          {/* STUD-1 (phone, up to 640 px, the student package's `.top`): the save state is a cloud, the title is in the paper. */}
          {saved === null ? null : (
            <span className={styles.cloud} data-cloud={saved.dot} role="img" aria-label={saved.text} title={saved.text}>
              <svg viewBox="0 0 16 16" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="M4.6 12.5h6.8a2.9 2.9 0 0 0 .4-5.77A4 4 0 0 0 4.2 6.4a3.05 3.05 0 0 0 .4 6.1Z" /><path d="m6.4 9.3 1.2 1.2 2.1-2.3" />
              </svg>
            </span>
          )}
          {/* The view switch "Pisanje / Kako vidi nastavnik" stays a click away; it gives way (scrolls) before "Predaja rada". */}
          {slot === null ? null : <span className={styles.slot}>{slot}</span>}
          <span className={styles.acts}>
            <button type="button" className={`${styles.btn} ${styles.opt} ${styles.focusBtn}`} data-tool-bar="focus" title={t.workspace.focusTip}
              aria-keyshortcuts="Control+Period Meta+Period" onClick={() => requestFocusMode()}>{t.workspace.focus}</button>
            <WorkSubmitEntryView assignmentId={assignmentId} base={base} readOnly={readOnly} inert={inert} online={online} before={before} />
            {end}
          </span>
        </div>
      </header>
    );
  }
  return (
    <header className={styles.bar} aria-label={t.workspace.barLabel}>
      {/* ED-DIZ (gornja traka, Daniel 9. 12.): the mark and the course line on the left, the title in the middle, every
          control on the right; the view switch sits beside "Predaja rada". */}
      <span className={styles.lead}>
        <a className={styles.mark} href={appHref(base, "/student/moji-zadaci")} title={t.workspace.backToAssignments} aria-label={`Ductura: ${t.workspace.backToAssignments.replace("← ", "")}`}>
          <DucturaMark className={styles.markIcon} />
        </a>
      </span>
      {/* Daniel 13. 12. (every editor alike): the mark alone on the left, the work's name with its line under it in the middle. */}
      <span className={styles.heading}>
        <span className={styles.stack}>
          <span className={styles.title} title={title ?? undefined}>{title ?? t.workspace.title}</span>
          {subtitle ? <span className={styles.meta} title={subtitle}><Deadline text={subtitle} /></span> : null}
        </span>
        {saved === null ? null : <span className={styles.saved} data-save-dot={saved.dot} title={saved.text} aria-hidden="true"><span className={styles.savedDot} /><span className={styles.savedText} data-label={saved.text} /></span>}
      </span>
      {/* Prototype nf2.js header(): Povijest, Prečaci, the sheet's colour and "Predaja rada", 8 px apart. The sheet switch names
          the sheet that is shown ("Bijeli list" on the white one), as headerPaint() does; pressed is the dark one. */}
      <div className={styles.group}>
        <span className={styles.tools}>
          {tools}
          <button type="button" className={`${styles.btn} ${styles.opt} ${styles.iconBtn}`} aria-pressed={!light} title="Prebaci boju lista"
            onClick={() => onTheme(light ? "dark" : "light")}>
            <Icon name={light ? "sun" : "moon"} /><span className={styles.word}>{light ? t.workspace.sheetThemeLight : t.workspace.sheetThemeDark}</span>
          </button>
        </span>
        {/* PR-1 (G-1): the shell's switches give way (they scroll) before "Predaja rada" is cut. */}
        {slot === null ? null : <span className={styles.slot}>{slot}</span>}
        <WorkSubmitEntryView assignmentId={assignmentId} base={base} readOnly={readOnly} inert={inert} online={online} before={before} />
        {end}
      </div>
    </header>
  );
}

/**
 * "Predaja rada": opens the submission screen, it does not submit. Without a network it is a disabled button with
 * the reason beside it, never a link that fails. Nothing on a read only work.
 */
export function WorkSubmitEntryView({
  assignmentId, base = "", readOnly = false, inert = false, online, before = null,
}: Pick<WorkspaceTopBarProps, "assignmentId" | "base" | "readOnly" | "inert"> & { online: boolean; before?: number | null }) {
  const count = before !== null && before > 0 ? before : null;
  const things = count === null ? null : beforeCountText(count);
  // PR-1 (G-1): the whole name on wide screens, "Predaja" up to 640 px; the name read aloud is always the whole one.
  // When the whole name starts with the short one, "Predaja" is always shown and only the rest is dropped on narrow
  // screens, so the visible text is always a part of the name (axe label-content-name-mismatch).
  const whole = t.workspace.submitWork;
  const short = rehearsal.submitShort;
  const names = whole.startsWith(short)
    ? <span className={styles.fullLabel}><span>{short}</span><span className={styles.wide}>{whole.slice(short.length)}</span></span>
    : <span className={styles.fullLabel}><span className={styles.wide}>{whole}</span><span className={styles.narrow} aria-hidden="true">{short}</span></span>;
  // STUD-1: on a phone the button is the package's "Predaj rad" with the send icon (the name read aloud stays the whole one).
  const label = <>{names}<span className={styles.phoneLabel} aria-hidden="true">
    <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M14 2 7 9M14 2l-4.5 12L7 9 2 6.5 14 2Z" /></svg>{rehearsal.submitPhone}</span></>;
  if (readOnly) return null;
  if (inert) return <button type="button" className={`${styles.btn} ${styles.pri}`} aria-disabled="true" aria-label={t.workspace.submitWork}>{label}</button>;
  if (!online) {
    return (
      <span className={styles.submit}>
        <button type="button" className={`${styles.btn} ${styles.pri}`} disabled aria-label={t.workspace.submitWork} aria-describedby={OFFLINE_NOTE}>{label}</button>
        <span id={OFFLINE_NOTE} className={styles.note}>{t.workspace.submitOffline}</span>
      </span>
    );
  }
  return (
    <span className={styles.submit}>
      {/* ED-81 (NF2-P23): like the mark, under the base the app is served under. */}
      <a className={`${styles.btn} ${styles.pri}`} href={appHref(base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}/predaja`)}
        onClick={openSubmitDialog}
        aria-label={things === null ? t.workspace.submitWork : `${t.workspace.submitWork}: ${things}`}>
        {label}
        {count === null ? null : <>{" "}<b className={styles.count} aria-hidden="true">{count}</b><b className={styles.countN} aria-hidden="true" data-count={count} /></>}
      </a>
      {things === null ? null : <span className={styles.note} aria-hidden="true">{things}</span>}
    </span>
  );
}

/**
 * ED-PREDAJA: a plain click opens the editor's submission dialog when the page holds one; a click with a
 * modifier (new tab or window) and a page without the dialog keep the link to the submission steps.
 */
function openSubmitDialog(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (requestSubmitDialog()) event.preventDefault();
}

/**
 * "Predaja rada" in the right panel's work tab (prototype features.js, the "Predaja" block): the same link and the
 * same count the top bar had.
 */
export function WorkSubmitEntry({ useBeforeCount = noCount, ...props }: Pick<WorkspaceTopBarProps, "assignmentId" | "base" | "readOnly" | "inert" | "useBeforeCount">) {
  const online = useOnline();
  const before = useBeforeCount();
  return <section className={styles.panelSubmit} aria-label={t.workspace.submitWork}><WorkSubmitEntryView {...props} online={online} before={before} /></section>;
}

/** The top bar of /rad/[assignmentId], reading the browser's network and the page's sheet theme. */
export default function WorkspaceTopBar({ useBeforeCount = noCount, ...props }: WorkspaceTopBarProps) {
  const online = useOnline();
  const theme = useSheetTheme();
  const before = useBeforeCount();
  const saved = useSaveChip();
  return <WorkspaceTopBarView {...props} online={online} theme={theme} onTheme={setSheetTheme} before={before} saved={saved} />;
}

/**
 * ED-DIZ: the course line with its deadline's date set apart ("…, rok <b>8. studenoga 2026. u 23:59</b>"); a line
 * without "rok " stays as it is. The whole line is the element's title.
 */
const DAY_MS = 24 * 60 * 60 * 1000;

/** ED-TRAKA-GORE: how the deadline stands at `now`: passed, less than 24 hours left, or later. */
export function dueState(iso: string, now: number): "passed" | "soon" | "later" | null {
  const at = Date.parse(iso);
  if (Number.isNaN(at)) return null;
  if (at <= now) return "passed";
  return at - now < DAY_MS ? "soon" : "later";
}

// setTimeout holds at most 2^31 - 1 ms (about 24 days); a later boundary is waited for in steps.
const MAX_TIMEOUT_MS = 2_147_483_647;

/** Renders again when the deadline enters its last 24 hours and when it passes, so an open editor keeps it true. */
function useDueBoundary(iso: string, fixed: boolean) {
  const [, setTick] = useState(0);
  useEffect(() => {
    if (fixed) return;
    const at = Date.parse(iso);
    if (Number.isNaN(at)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const arm = () => {
      const now = Date.now();
      const next = [at - DAY_MS, at].find((boundary) => boundary > now);
      if (next === undefined) return;
      timer = setTimeout(() => { setTick((tick) => tick + 1); arm(); }, Math.min(next - now + 50, MAX_TIMEOUT_MS));
    };
    arm();
    return () => clearTimeout(timer);
  }, [iso, fixed]);
}

/** ED-TRAKA-GORE: the whole deadline in one place ("Rok 31. siječnja 2027. u 23:59"), marked once it is near or past. */
function DueLine({ iso, now }: { iso: string; now?: number }) {
  useDueBoundary(iso, now !== undefined);
  const state = dueState(iso, now ?? Date.now());
  const time = formatDateTimeHr(iso);
  if (state === null || time === iso) return null;
  const text = state === "passed" ? t.workspace.duePassed : state === "soon" ? t.workspace.dueSoon : t.workspace.dueLine;
  const at = text.indexOf("{time}");
  return (
    <span className={`${styles.meta} ${styles.dueLine}`} data-due={state} title={text.replace("{time}", time)}>
      {text.slice(0, at)}<b className={styles.due}>{time}</b>{text.slice(at + "{time}".length)}
    </span>
  );
}

function Deadline({ text }: { text: string }) {
  const at = text.lastIndexOf("rok ");
  if (at < 0) return <>{text}</>;
  const cut = at + "rok ".length;
  return <>{text.slice(0, cut)}<b className={styles.due}>{text.slice(cut)}</b></>;
}

const noCount = (): number | null => null;
