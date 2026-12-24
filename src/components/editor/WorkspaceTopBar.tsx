"use client";

import { createContext, useContext, useEffect, useState, type MouseEvent, type ReactNode } from "react";

import { DucturaMark } from "@ductura/ui";

import { useOnline } from "../../client/online-status";
import { formatDateTimeHr } from "../../lib/i18n/hr";
import { messagesHr as t } from "../../lib/i18n/messages.hr";
import { appHref } from "../shell/nav";
import type { SheetTheme } from "../../lib/ui/sheet-theme";
import { setSheetTheme, useSheetTheme } from "../shell/useSheetTheme";
import { ContentsMenuSlot, studentSidesHr } from "./layout-prefs/contents-menu";
import { requestSubmitDialog } from "./commands/submit-dialog-event";
import { activeWorkMode, WORK_EXPERIENCE_MODES } from "./experience/work-experience";
import { mentorViewHr, setMentorView, toggleMentorView, useMentorPreviewAvailable, useMentorView } from "./experience/mentor-view";
import { requestPanel } from "./layout-prefs/open-panel";
import { useSaveChip, type SaveChip } from "./save-chip";
import { SaveStateDialog } from "./save-state/SaveStateDialog";
import { requestConflictDialog, useSaveStateShown } from "./save-state/save-state-store";
import { saveStateHr } from "./save-state/save-state-view";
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
  /** No document is open yet: writing modes, mentor view and submission wait for it. */
  readonly inert?: boolean;
  /** ED-OGL-1: why the bar is inert, said in the tooltip of every control that waits (absent: no tooltip of its own). */
  readonly inertReason?: string;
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
 * What the shell puts between the title and the actions (the shortcut list's host; the view
 * switch to a separate teacher page is gone, ED-MENTOR-POGLED). The host provides it; without a
 * provider the bar has nothing there.
 */
export const TopBarSlot = createContext<ReactNode>(null);

/** The shell's buttons at the start of the prototype's `.nf2h` group: "Povijest" and "Prečaci" (before the sheet colour). */
export const TopBarToolsSlot = createContext<ReactNode>(null);

/** The student's "Reprodukcija" link: beside the mode tabs on wide bars, after "Predaja rada" where the tabs are hidden. */
export const TopBarEndSlot = createContext<ReactNode>(null);

/**
 * ED-TRAKA-GORE (Daniel 12. 12.): the student's editing tools, given by the workspace layout. With them the bar is the
 * one calm top bar: the mark and the title with the whole deadline on the left, the tools in the middle, Fokus and
 * "Predaja rada" on the right. Povijest, Prečaci, the sheet's colour and the view switch are then in the menus.
 */
export const TopBarCenterSlot = createContext<ReactNode>(null);

/** ED-DIZ (gornja traka): 16 px line icons beside the bar's words; the word stays, the icon is decoration. */
const UTILITY_ICONS = {
  history: <><path d="M3.5 8a4.5 4.5 0 1 0 1.3-3.2" /><path d="M3.5 2.5v2.5H6" /><path d="M8 5.5V8l1.8 1.2" /></>,
  keys: <><rect x="1.75" y="4" width="12.5" height="8" rx="1.5" /><path d="M4.5 6.75h.01M7 6.75h.01M9.5 6.75h.01M12 6.75h.01M5 9.5h6" /></>,
  sun: <><circle cx="8" cy="8" r="2.75" /><path d="M8 1.75v1.5M8 12.75v1.5M1.75 8h1.5M12.75 8h1.5M3.6 3.6l1 1M11.4 11.4l1 1M3.6 12.4l1-1M11.4 4.6l1-1" /></>,
  moon: <path d="M13 9.6A5.25 5.25 0 0 1 6.4 3a5.25 5.25 0 1 0 6.6 6.6Z" />,
} as const;

// Lucide drawings from Ductura_Student. See public/ogledni-rad/vendor/lucide-LICENSE.txt.
const STUDENT_ICONS = {
  menu: <><path d="M4 5h16" /><path d="M4 12h16" /><path d="M4 19h16" /></>,
  pen: <><path d="M13 21h8" /><path d="M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z" /></>,
  book: <><path d="M12 7v14" /><path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" /></>,
  check: <><path d="M13 5h8" /><path d="M13 12h8" /><path d="M13 19h8" /><path d="m3 17 2 2 4-4" /><path d="m3 7 2 2 4-4" /></>,
  cloud: <><path d="m17 15-5.5 5.5L9 18" /><path d="M5.516 16.07A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 3.501 7.327" /></>,
  eye: <><path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" /><circle cx="12" cy="12" r="3" /></>,
  send: <><path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z" /><path d="m21.854 2.147-10.94 10.939" /></>,
} as const;

const ICONS = { ...UTILITY_ICONS, ...STUDENT_ICONS };
export type TopBarIcon = keyof typeof ICONS;

function Icon({ name }: { name: TopBarIcon }) {
  const student = name in STUDENT_ICONS;
  return (
    <svg className={styles.icon} viewBox={student ? "0 0 24 24" : "0 0 16 16"} width={student ? 18 : 16} height={student ? 18 : 16}
      fill="none" stroke="currentColor" strokeWidth={student ? 1.75 : 1.4} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" focusable="false">{ICONS[name]}</svg>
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

/**
 * The save state of a page without a journal (a skica) as the sample's `.saved`: the cloud with its words, only the cloud
 * where the bar is narrow. The words are whole ("na uređaju"), so nobody reads them as kept on the server.
 */
export function SavedMark({ text, dot }: { text: string; dot: "ok" | "saving" }) {
  return <>
    <span className={styles.cloud} data-cloud={dot} role="img" aria-label={text} title={text}><Icon name="cloud" /></span>
    <span className={styles.acts}>
      <span className={styles.savedChip} role="img" data-save={dot} title={text} aria-label={text}><Icon name="cloud" /><span aria-hidden="true">{text}</span></span>
    </span>
  </>;
}

/** Both hosts use the same eye and label. Only a genuine preview toggle has a pressed state. */
export function WorkspaceRoleButton({ target, label, title, pressed, disabled, onClick }: {
  target: "mentor" | "student"; label: string; title: string; pressed?: boolean | undefined; disabled?: boolean; onClick: () => void;
}) {
  return (
    <button type="button" className={`${styles.btn} ${styles.opt} ${styles.roleBtn}`}
      data-mentor-switch={target === "mentor" ? "" : undefined} data-student-switch={target === "student" ? "" : undefined}
      title={title} aria-label={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      <Icon name="eye" /><span>{label}</span>
    </button>
  );
}

/** STUD-3: the package's mode tabs and the Mentor toggle (its `renderTop`); the words are the package's. */
export const ReadingSlot = createContext<{ active: boolean; change: (active: boolean) => void } | null>(null);

export const ReviewSlot = createContext<{ active: boolean; resume: () => void } | null>(null);

const MODES = { label: "Način rada", write: WORK_EXPERIENCE_MODES[0].label, read: WORK_EXPERIENCE_MODES[1].label,
  check: WORK_EXPERIENCE_MODES[2].label, mentor: mentorViewHr.button, submit: "Predaj rad" } as const;

const OFFLINE_NOTE = "radni-prostor-bez-mreze";

/** Render the same three modes for readers and writers. The reader cannot enter writing mode. */
export function WorkspaceModes({ readOnly, inert = false, inertReason, before = null, end }: {
  readOnly: boolean; inert?: boolean; inertReason?: string | undefined; before?: number | null; end: ReactNode;
}) {
  const reading = useContext(ReadingSlot);
  const review = useContext(ReviewSlot);
  const mode = activeWorkMode(readOnly ? !review?.active : reading?.active === true, review?.active === true);
  return (<>
    <button type="button" className={mode === "write" ? `${styles.tab} ${styles.tabOn}` : styles.tab}
      disabled={inert || readOnly} title={inert ? inertReason : undefined} onClick={() => { setMentorView(false); (review?.resume ?? (() => reading?.change(false)))(); }} aria-current={mode === "write" ? "page" : undefined}><Icon name="pen" />{MODES.write}</button>
    <button type="button" className={mode === "read" ? `${styles.tab} ${styles.tabOn}` : styles.tab}
      disabled={inert || (!reading && !readOnly)} title={inert ? inertReason : undefined} onClick={() => { setMentorView(false); if (readOnly) review?.resume(); else reading?.change(true); }} aria-current={mode === "read" ? "page" : undefined}><Icon name="book" />{MODES.read}</button>
    {/* Package: no visible badge; the count of what is left before the submission is in the tab's name and title. */}
    <button type="button" className={mode === "check" ? `${styles.tab} ${styles.tabOn}` : styles.tab}
      disabled={inert} aria-current={mode === "check" ? "page" : undefined} onClick={() => { setMentorView(false); reading?.change(false); requestPanel("review"); }}
      aria-label={before !== null && before > 0 ? `${MODES.check}: ${beforeCountText(before)}` : undefined}
      title={inert && inertReason ? inertReason : before !== null && before > 0 ? `${MODES.check}: ${beforeCountText(before)}` : undefined}>
      <Icon name="check" />{MODES.check}
    </button>
    {/* Daniel 20. 12.: "Reprodukcija" (not in the sample) sits with the modes, beside Provjera; below 761 px it stays at the end. */}
    {end === null ? null : <span className={styles.tabEnd}>{end}</span>}
  </>);
}

/** Shared layout for both roles. Each host supplies only actions it can perform. */
export function WorkspaceHeader({
  title, subtitle, context, dueAt, now, backHref, backLabel, barLabel, tabs, tabsLabel, actions, teacherLive,
}: {
  title: string | null; subtitle?: string | null; context?: string | null; dueAt?: string | null; now?: number | undefined;
  backHref: string; backLabel: string; barLabel: string; tabs: ReactNode; tabsLabel: string; actions: ReactNode; teacherLive?: boolean;
}) {
  const center = useContext(TopBarCenterSlot);
  // From 761 to 1090 px the sample's top bar opens the contents itself ("Sadržaj i alati"); the layout offers it only there.
  const contents = useContext(ContentsMenuSlot);
  const mark = (
    <a className={`${styles.mark} ${styles.brand}`} href={backHref} title={backLabel} aria-label={`Ductura: ${backLabel.replace("← ", "")}`}>
      <DucturaMark className={styles.markIcon} />
      <span className={styles.wordmark} aria-hidden="true">Ductura</span>
    </a>
  );
  return (
    <header className={`${styles.bar} ${styles.one}`} aria-label={barLabel} data-one-bar="" data-teacher-live={teacherLive ? "" : undefined}>
      <span className={styles.lead}>
        {contents === null ? mark : (
          <span className={styles.logoArea}>
            <button type="button" className={styles.menuBtn} aria-label={studentSidesHr.menu} title={`${studentSidesHr.menu} (Ctrl+\\)`}
              aria-keyshortcuts="Control+\ Meta+\" aria-expanded={contents.open} onClick={contents.toggle}>
              <Icon name="menu" />
            </button>
            {mark}
          </span>
        )}
        <span className={styles.named}>
          <span className={styles.titleRow}>
            {/* No save dot beside the title (Daniel 12. 12.): the status line at the foot says how the work is saved. */}
            <span className={styles.title} title={[title, context].filter(Boolean).join(", ") || undefined}>{title ?? t.workspace.title}</span>
          </span>
          {dueAt ? <DueLine iso={dueAt} now={now} /> : subtitle ? <span className={styles.meta} title={subtitle}><Deadline text={subtitle} /></span> : null}
        </span>
      </span>
      <div className={styles.center}>{center}</div>
      <nav className={styles.tabs} aria-label={tabsLabel}>{tabs}</nav>
      <div className={styles.group}>{actions}</div>
    </header>
  );
}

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
  inertReason,
  online,
  theme,
  onTheme,
  before = null,
  saved = null,
  onSaveState,
}: Omit<WorkspaceTopBarProps, "useBeforeCount"> & { online: boolean; theme: SheetTheme; onTheme: (theme: SheetTheme) => void; before?: number | null; saved?: SaveChip | null; onSaveState?: () => void }) {
  const light = theme === "light";
  const slot = useContext(TopBarSlot);
  const tools = useContext(TopBarToolsSlot);
  const end = useContext(TopBarEndSlot);
  const center = useContext(TopBarCenterSlot);
  const previewAvailable = useMentorPreviewAvailable();
  const mentorOn = useMentorView();
  if (center !== null) {
    return (
      <WorkspaceHeader title={title} subtitle={subtitle} context={context} dueAt={dueAt} now={now}
        backHref={appHref(base, "/student/moji-zadaci")} backLabel={t.workspace.backToAssignments}
        barLabel={t.workspace.barLabel} tabsLabel={MODES.label}
        tabs={<WorkspaceModes readOnly={readOnly} inert={inert} inertReason={inertReason} before={before} end={end} />}
        actions={<>
          {/* STUD-1 (phone, up to 640 px, the student package's `.top`): the save state is a cloud, the title is in the paper. */}
          {/* ED-OGL-6 §12: with a live status bar it is the sample's `saveState` button that opens "Spremanje". */}
          {saved === null ? null : onSaveState ? (
            <button type="button" className={`${styles.cloud} ${styles.chipBtn}`} data-cloud={saved.dot} aria-label={`${saveStateHr.open}: ${saved.text}`} title={saved.text}
              aria-haspopup="dialog" onClick={onSaveState}>
              <Icon name="cloud" />
            </button>
          ) : (
            <span className={styles.cloud} data-cloud={saved.dot} role="img" aria-label={saved.text} title={saved.text}>
              <Icon name="cloud" />
            </span>
          )}
          {/* The shell's slot gives way (scrolls) before "Predaja rada". */}
          {slot === null ? null : <span className={styles.slot}>{slot}</span>}
          <span className={styles.acts}>
            {/* Package `.saved`: the status bar's chip, mirrored (display only; the status bar says it aloud). */}
            {/* ED-OGL-6 §12: with a live status bar the chip is the sample's `.saved` button that opens "Spremanje". */}
            {saved === null ? null : onSaveState
              ? <button type="button" className={`${styles.savedChip} ${styles.chipBtn}`} data-save={saved.dot} title={saved.text} aria-label={`${saveStateHr.open}: ${saved.text}`} aria-haspopup="dialog" onClick={onSaveState}><Icon name="cloud" /><span aria-hidden="true">{saved.text.startsWith("Spremljeno") ? "Spremljeno" : saved.text}</span></button>
              : <span className={styles.savedChip} role="img" data-save={saved.dot} title={saved.text} aria-label={saved.text}><Icon name="cloud" /><span aria-hidden="true">{saved.text.startsWith("Spremljeno") ? "Spremljeno" : saved.text}</span></span>}
            <i className={styles.rule} aria-hidden="true" />
            {/* Package: no Fokus in the top bar; the toolbar's own Fokus tool (and the palette) carries it. */}
            <WorkspaceRoleButton target="mentor" label={MODES.mentor}
              title={inert && inertReason ? inertReason : !readOnly ? mentorViewHr.comments : mentorOn ? mentorViewHr.on : mentorViewHr.off}
              pressed={readOnly && previewAvailable ? mentorOn : undefined} disabled={inert || (readOnly && !previewAvailable)}
              onClick={readOnly ? toggleMentorView : () => requestPanel("comments")} />
            <WorkSubmitEntryView assignmentId={assignmentId} base={base} readOnly={readOnly} inert={inert} inertReason={inertReason} online={online} before={before} name={MODES.submit} onTab />
            {end === null ? null : <span className={styles.endNarrow}>{end}</span>}
          </span>
        </>}
      />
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
  assignmentId, base = "", readOnly = false, inert = false, inertReason, online, before = null, name, onTab = false,
}: Pick<WorkspaceTopBarProps, "assignmentId" | "base" | "readOnly" | "inert" | "inertReason"> & { online: boolean; before?: number | null; name?: string; onTab?: boolean }) {
  // STUD-3: in the one bar the count sits on the Provjera tab and the button carries the send icon; the name still says it.
  const things = before !== null && before > 0 ? beforeCountText(before) : null;
  const count = onTab || before === null || before <= 0 ? null : before;
  const sendIcon = onTab ? <Icon name="send" /> : null;
  // PR-1 (G-1): the whole name on wide screens, "Predaja" up to 640 px; the name read aloud is always the whole one.
  // When the whole name starts with the short one, "Predaja" is always shown and only the rest is dropped on narrow
  // screens, so the visible text is always a part of the name (axe label-content-name-mismatch).
  // STUD-3: the one top bar says "Predaj rad" as the package does; the panel and the older bar keep "Predaja rada".
  const whole = name ?? t.workspace.submitWork;
  const short = rehearsal.submitShort;
  const names = whole.startsWith(short)
    ? <span className={styles.fullLabel}><span>{short}</span><span className={styles.wide}>{whole.slice(short.length)}</span></span>
    : <span className={styles.fullLabel}><span className={styles.wide}>{whole}</span><span className={styles.narrow} aria-hidden="true">{short}</span></span>;
  // STUD-1: on a phone the button is the package's "Predaj rad" with the send icon (the name read aloud stays the whole one).
  const body = <>{sendIcon}{names}<span className={styles.phoneLabel} aria-hidden="true">{rehearsal.submitPhone}</span></>;
  if (readOnly) return null;
  if (inert) return <button type="button" className={`${styles.btn} ${styles.pri}`} aria-disabled="true" aria-label={whole} title={inertReason}>{body}</button>;
  if (!online) {
    return (
      <span className={styles.submit}>
        <button type="button" className={`${styles.btn} ${styles.pri}`} disabled aria-label={whole} aria-describedby={OFFLINE_NOTE}>{body}</button>
        <span id={OFFLINE_NOTE} className={styles.note}>{t.workspace.submitOffline}</span>
      </span>
    );
  }
  return (
    <span className={styles.submit}>
      {/* ED-81 (NF2-P23): like the mark, under the base the app is served under. */}
      <a className={`${styles.btn} ${styles.pri}`} href={appHref(base, `/student/radni-prostor/${encodeURIComponent(assignmentId)}/predaja`)}
        onClick={openSubmitDialog}
        aria-label={things === null ? whole : `${whole}: ${things}`}>
        {body}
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

/** The top bar of /rad/[assignmentId], reading the browser's network and the page's sheet theme. */
export default function WorkspaceTopBar({ useBeforeCount = noCount, ...props }: WorkspaceTopBarProps) {
  const online = useOnline();
  const theme = useSheetTheme();
  const before = useBeforeCount();
  const saved = useSaveChip();
  const shown = useSaveStateShown();
  const [stateOpen, setStateOpen] = useState(false);
  // ED-OGL-6 §12: "Spremanje" only beside a live status bar; on a conflict it leads to the conflict dialog when one is shown.
  const onSaveState = shown === null ? undefined : () => { if (shown.level === "conflict" && requestConflictDialog()) return; setStateOpen(true); };
  return (
    <>
      <WorkspaceTopBarView {...props} online={online} theme={theme} onTheme={setSheetTheme} before={before} saved={saved} onSaveState={onSaveState} />
      {stateOpen && shown !== null ? <SaveStateDialog shown={shown} onClose={() => setStateOpen(false)} /> : null}
    </>
  );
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
