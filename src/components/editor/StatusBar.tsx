"use client";

import { saveStateContent, type SaveStateName } from "@ductura/ui";
import { useEffect, useRef, useState, type ReactNode } from "react";

import { pluralHr } from "../../lib/i18n/hr";
import { messagesHr as t } from "../../lib/i18n/messages.hr";

import { requestDialog, useDialogOffered } from "./commands/dialog-request";
import { editorCommandsHr } from "./commands/messages.hr";
import packageStyles from "./PackageBar.module.css";
import { SaveChipMirror } from "./save-chip";
import { ScopeAnnounce } from "./ScopeAnnounce";
import styles from "./StatusBar.module.css";

/**
 * What the status bar is told about saving (WEB-14). `receiptSigned`: the
 * server's last answer carried a receipt whose Ed25519 signature checked out.
 * `blocked`: editor-core found the document open in another tab (A-12).
 */
export type StatusSave = {
  readonly state: SaveStateName;
  readonly receiptSigned: boolean;
  readonly blocked: boolean;
};

/**
 * The state the chip may show. SYNCED ("Spremljeno na poslužitelju") only with
 * a signed receipt (B-6): without one the text is known to be on the device
 * only, so the chip says that and nothing more.
 */
export function shownSaveState(save: Pick<StatusSave, "state" | "receiptSigned">): SaveStateName {
  return save.state === "SYNCED" && !save.receiptSigned ? "LOCAL_DURABLE" : save.state;
}

/** The phases of the writing page's document provider (LocalDocument). */
export type DocumentPhase = "loading" | "blocked" | "ready" | "recovery" | "unavailable" | "signed-out";

/**
 * What the document provider reports, as the bar reads it (WEB-14b).
 * `receiptVerifiedHere`: the explicit result of the receipt check, true only
 * once a receipt for the text on the sheet passed the Ed25519 check in this
 * page session (G3). A SYNCED read back from the journal (a reload, or the
 * server's version taken over) is not that: until a new receipt is verified
 * here the bar says the text is on the device. The local saver never sends,
 * so it never passes true.
 */
export type SaveRead = {
  readonly phase: DocumentPhase;
  readonly state: SaveStateName | null;
  readonly receiptVerifiedHere: boolean;
};

/**
 * The bar's `save` for one read of the provider, or null while there is no
 * state to claim: the journal is still read, the browser has no storage, or
 * the session has ended. Another tab's lock shows the block (A-12) and no
 * state; a sheet in recovery says RECOVERY_REQUIRED, never its last state.
 */
export function statusSaveOf(read: SaveRead): StatusSave | null {
  if (read.phase === "blocked") return { state: "LOCAL_DURABLE", receiptSigned: false, blocked: true };
  if (read.phase === "recovery") return { state: "RECOVERY_REQUIRED", receiptSigned: false, blocked: false };
  if (read.phase !== "ready" || read.state === null) return null;
  return { state: read.state, receiptSigned: read.receiptVerifiedHere && read.state === "SYNCED", blocked: false };
}

/** The assignment's word limits as student.assignment-requirements.get gives them (WEB-22). */
export type ScopeRange = { readonly min: number; readonly max: number } | null;

/**
 * ED-48 (P2-24): the page estimate as the prototype makes it (app.js, rules.js, text2.js):
 * 350 words a page, rounded up, at least one; none before the first word. The orchestrator
 * set the prototype as the source; length-line's 300 is a different, older measure.
 */
export const WORDS_PER_PAGE = 350;
export const pagesApprox = (words: number): number => (words > 0 ? Math.max(1, Math.ceil(words / WORDS_PER_PAGE)) : 0);

/** "1.200": thousands grouped with a dot, as E-7 writes the range. */
export const groupDot = (n: number): string => String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

/**
 * The length part of the bar (WEB-23, S: E-7): "340 riječi, opseg 1.200 do
 * 1.600, vidite samo Vi" (drawn as separate parts, ScopeParts). `words` counts the text of the work only (notes are
 * not counted) and is null while no editor counts it; `range` is null while
 * the assignment's range is not known. Null when there is nothing to say.
 */
export function scopeLine(words: number | null, range: ScopeRange): string | null {
  const parts = scopeParts(words, range);
  return parts === null ? null : parts.join(", ");
}

/**
 * S-07: the same line as separate parts. The bar draws each in its own element 12 px apart,
 * so there is no "·" between them; `scopeLine` joins them with a comma for plain text.
 */
export function scopeParts(words: number | null, range: ScopeRange): string[] | null {
  const parts: string[] = [];
  if (words !== null && range !== null) {
    // S1 (prototype renderStatus): "1.234 / 6.000 do 8.000 riječi" in one part when both are known.
    parts.push(t.workspace.scopeCount.replace("{words}", groupDot(words)).replace("{min}", groupDot(range.min)).replace("{max}", groupDot(range.max)));
  } else if (words !== null) {
    parts.push(`${groupDot(words)} ${pluralHr(words, "riječ", "riječi", "riječi")}`);
  } else if (range !== null) {
    parts.push(t.workspace.scopeRange.replace("{min}", groupDot(range.min)).replace("{max}", groupDot(range.max)));
  }
  // ED-48 (P2-24): "≈ n str." after the count and the range, as in the prototype; none before the first word.
  const pages = words === null ? 0 : pagesApprox(words);
  if (pages > 0) parts.push(t.workspace.pagesApprox.replace("{pages}", String(pages)));
  const standing = scopeStanding(words, range);
  if (standing !== null && words !== null && range !== null) parts.push(scopeFact(standing, words, range));
  if (parts.length === 0) return null;
  parts.push(t.workspace.scopePrivate);
  return parts;
}

/**
 * The length of the bar as the prototype writes it (nf2.js X.render.status over app.js renderStatus): ONE element,
 * "340 / 1200 do 1600 riječi · ≈ 1 str. · još 860 do donje granice". Count and range are not grouped (the prototype
 * prints D.words, TASK.min, TASK.max as they are); only the difference in the last part is (fmtN). At least
 * "≈ 1 str." even for an empty text, as the prototype's Math.max(1, ...).
 */
export function scopeText(words: number | null, range: ScopeRange): string | null {
  const pages = words === null ? null : t.workspace.pagesApprox.replace("{pages}", String(Math.max(1, Math.ceil(words / WORDS_PER_PAGE))));
  const standing = scopeStanding(words, range);
  if (words !== null && range !== null && standing !== null) {
    return [t.workspace.scopeCount.replace("{words}", String(words)).replace("{min}", String(range.min)).replace("{max}", String(range.max)), pages, scopeFact(standing, words, range)].join(", ");
  }
  if (words !== null) return [`${words} ${pluralHr(words, "riječ", "riječi", "riječi")}`, pages].join(", ");
  if (range !== null) return t.workspace.scopeRange.replace("{min}", String(range.min)).replace("{max}", String(range.max));
  return null;
}

type Dot = "ok" | "err" | "saving" | "local" | "plain";

/**
 * The save chip as the prototype writes it (app.js renderStatus, features.js, nf2.js): an 8 px dot with 6 px
 * margin and the text in the bar's own 12 px ink-2, no bold. The texts are the prototype's; the levels follow
 * `shownSaveState`, `blocked` and `online`.
 */
export function chipOf(state: SaveStateName, blocked: boolean, online: boolean, waiting?: string): { text: string; dot: Dot } {
  if (blocked) return { text: "Otvoreno u drugoj kartici, samo čitanje", dot: "plain" };
  // The labels are SAVE_STATES' (packages/ui save-state.ts), the ones the forbidden-terms scanner reads.
  const label = saveStateContent(state).text;
  if (state === "CONFLICT" || state === "ERROR" || state === "RECOVERY_REQUIRED") return { text: label, dot: "err" };
  if (!online) {
    // Offline claims local durability only once the saver confirms the local save (LOCAL_DURABLE, or SYNCED which
    // the caller has not downgraded); EDITING, SAVING_LOCAL, SYNCING and the like keep their own label.
    const saved = state === "SYNCED" || state === "LOCAL_DURABLE";
    const shown = saved ? saveStateContent("LOCAL_DURABLE").text : label;
    return { text: ["Izvan mreže", shown.charAt(0).toLocaleLowerCase("hr") + shown.slice(1), ...(waiting ? [waiting] : [])].join(", "), dot: saved ? "local" : "saving" };
  }
  if (state === "SYNCED") return { text: label, dot: "ok" };
  if (state === "LOCAL_DURABLE") return { text: label, dot: "local" };
  return { text: label, dot: "saving" };
}

function Chip({ text, dot, live }: { text: string; dot: Dot; live: boolean }) {
  // data-tone: the level of the chip, as SaveState marks it (the bar's tests and the sistem find the chip by it).
  // ED-DIZ: the top bar's dot beside the title shows the same chip (save-chip.ts, display only).
  return <span className={styles.chip} data-tone={dot} role={live ? "status" : undefined}><span className={`${styles.dot} ${styles[dot]}`} aria-hidden="true" />{text}<SaveChipMirror text={text} dot={dot} /></span>;
}
/** The length line of the bar: one element per part (S-07), the parts 12 px apart. */
export function ScopeParts({ parts, className }: { parts: readonly string[]; className?: string }) {
  return <span className={`${styles.scopeParts} ${className ?? ""}`.trim()}>{parts.map((part) => <span key={part}>{part}</span>)}</span>;
}

/** ED-04 (NF2-P6): where the count stands against the assignment's range; null without either. */
export type ScopeStanding = "below" | "within" | "above";

export function scopeStanding(words: number | null, range: ScopeRange): ScopeStanding | null {
  if (words === null || range === null) return null;
  return words < range.min ? "below" : words > range.max ? "above" : "within";
}

/** The plain fact beside the range, without colour: it describes the task, not the student. */
function scopeFact(standing: ScopeStanding, words: number, range: NonNullable<ScopeRange>): string {
  if (standing === "below") return t.workspace.scopeBelow.replace("{n}", groupDot(range.min - words));
  if (standing === "above") return t.workspace.scopeAbove.replace("{n}", groupDot(words - range.max));
  return t.workspace.scopeWithin;
}

/** The one sentence said when the count crosses a limit (never on opening, never while typing inside a band). */
export function scopeSaid(standing: ScopeStanding, words: number, range: NonNullable<ScopeRange>): string {
  if (standing === "below") return t.workspace.scopeSaidBelow;
  if (standing === "within") return t.workspace.scopeSaidWithin;
  const over = words - range.max;
  return t.workspace.scopeSaidAbove.replace("{n}", groupDot(over)).replace("{words}", pluralHr(over, "riječ", "riječi", "riječi"));
}

/**
 * The 30 px status bar under the sheet. `save` is null while no journal is
 * open on this page: the bar then says that nothing is saved here, never a
 * save state. A submitted work (`readOnly`) says it is read only instead.
 * `length` is the scope line (WEB-23); `children` takes the rest of the bar.
 *
 * With `online` (the product editor, ED-01c): the chip is not a live region,
 * so a pause in typing is not announced; `said` is, in its own region, and
 * the page sets it only when the level changes. Offline the chip adds what
 * `waiting` counts (NF2-P2 c).
 */
export default function StatusBar({
  save,
  readOnly = false,
  length,
  children,
  afterSave,
  trailing,
  online,
  waiting = null,
  awaitingReply = false,
  said = null,
  zoom,
  profile,
  idleText,
}: {
  /** ED-OGL-1: what the chip says while no journal is open yet (a work not started); absent: that nothing is saved here. */
  idleText?: string;
  /** STUD-3 (package `bottom()`): the bar as the student package draws it; see PackageBar. Absent: the bar as it was. */
  zoom?: ReactNode;
  /** STUD-3: the faculty's short name for the bar's "<profile> Lekta" label; absent: "Lekta". */
  profile?: string | null;
  save: StatusSave | null;
  readOnly?: boolean;
  length?: { readonly words: number | null; readonly range: ScopeRange };
  children?: ReactNode;
  /** S1 (prototype): right after the save chip, "Što se bilježi". */
  afterSave?: ReactNode;
  /** S1 (prototype): at the right edge, after everything else, "Poruka sebi". */
  trailing?: ReactNode;
  online?: boolean;
  /** Offline only: what waits to be sent, as `waitingText` writes it. */
  waiting?: string | null;
  awaitingReply?: boolean;
  said?: string | null;
}) {
  const scope = length === undefined ? null : scopeText(length.words, length.range);
  const calm = online !== undefined;
  const waitingLine = online === false && waiting ? waiting : undefined;
  const activeChip = (value: StatusSave) => awaitingReply && !value.blocked && value.state === "LOCAL_DURABLE"
    ? <Chip text={t.workspace.awaitingReply} dot="local" live={!calm} />
    : <Chip {...chipOf(shownSaveState(value), value.blocked, online !== false, waitingLine)} live={!calm} />;
  if (zoom !== undefined) {
    const chip = readOnly ? <Chip text={t.workspace.readOnly} dot="ok" live={!calm} />
      : save === null ? <Chip text={idleText ?? t.workspace.statusNoJournal} dot="local" live={!calm} />
      : activeChip(save);
    return (
      <PackageBar words={length?.words ?? null} chip={chip} said={calm ? (said ?? "") : null} zoom={zoom} profile={profile ?? null} afterSave={afterSave} trailing={trailing}
        scope={scope} announce={length === undefined ? null : <ScopeAnnounce words={length.words} range={length.range} />}>{children}</PackageBar>
    );
  }
  return (
    <footer className={styles.bar} aria-label={t.workspace.status}>
      {readOnly ? (
        <Chip text={t.workspace.readOnly} dot="ok" live={!calm} />
      ) : save === null ? (
        <Chip text={t.workspace.statusNoJournal} dot="local" live={!calm} />
      ) : (
        activeChip(save)
      )}
      {afterSave}
      {calm ? <span className={styles.said} role="status">{said ?? ""}</span> : null}
      {scope === null ? null : <span>{scope}</span>}
      {length === undefined ? null : <ScopeAnnounce words={length.words} range={length.range} />}
      {children}
      {trailing === undefined || trailing === null ? null : <span className={styles.trailing}>{trailing}</span>}
    </footer>
  );
}

const words = (n: number) => `${n} ${pluralHr(n, "riječ", "riječi", "riječi")}`;
const MORE = "Više o stanju rada";

/** Package icons (lucide, ISC): a bar chart and a graduation cap, 16 px. */
const Icon = ({ d }: { d: readonly string[] }) => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
    {d.map((path) => <path key={path} d={path} />)}
  </svg>
);

/** Display plain status text in hosts that don't provide the corresponding dialog. */
function StatusShortcut({ dialog, label, icon, children }: {
  dialog: "stats" | "rules" | "lekta";
  label: string;
  icon: ReactNode;
  children?: ReactNode;
}) {
  const available = useDialogOffered(dialog);
  const title = dialog === "stats" ? "Statistika rada" : dialog === "lekta" ? "Alati za pisanje" : editorCommandsHr.rules;
  const content = <>{icon}<span className={packageStyles.statText}>{children ?? label}</span></>;
  if (!available) return <span className={packageStyles.stat}>{content}</span>;
  return (
    <button type="button" className={packageStyles.stat} title={title} aria-haspopup="dialog"
      aria-label={label ? `${label}, ${title}` : title} data-status-act={dialog} onClick={() => requestDialog(dialog)}>
      {content}
    </button>
  );
}

/**
 * STUD-3 (package `bottom()`): the status bar as the student package draws it. At the left the word count with its bar
 * icon, a rule and the profile label; at the right `zoom` (text size, theme and export, supplied by the host); the rest
 * (save state, "Što se bilježi", "Poruka sebi", what is left to check, the range, the selection) is in "..." at the very end.
 */
function PackageBar({ words: count, chip, said, zoom, profile, afterSave, trailing, scope, announce, children }: {
  words: number | null;
  chip: ReactNode;
  said: string | null;
  zoom: ReactNode;
  profile: string | null;
  afterSave?: ReactNode;
  trailing?: ReactNode;
  scope: string | null;
  announce: ReactNode;
  children?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const lekta = useDialogOffered("lekta");
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return undefined;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || (e.target instanceof Element && e.target.closest("dialog[open]"))) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", key); };
  }, [open]);
  return (
    <footer className={packageStyles.bar} aria-label={t.workspace.status} data-status-bar="package">
      <StatusShortcut dialog="stats" label={count === null ? "" : words(count)}
        icon={<Icon d={["M5 21v-6", "M12 21V3", "M19 21V9"]} />} />
      <i className={packageStyles.rule} aria-hidden="true" />
      <StatusShortcut dialog={lekta ? "lekta" : "rules"} label={profile ? `${profile} Lekta` : "Lekta"}
        icon={<Icon d={["M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z", "M22 10v6", "M6 12.5V16a6 3 0 0 0 12 0v-3.5"]} />}>
        {profile ? <><span className={packageStyles.profile}>{profile}</span> Lekta</> : null}
      </StatusShortcut>
      {said === null ? null : <span className={packageStyles.said} role="status">{said}</span>}
      {announce}
      {scope === null ? null : <span className={packageStyles.scope}>{scope}</span>}
      <span className={packageStyles.grow} />
      <span className={packageStyles.right}>{zoom}</span>
      <div className={packageStyles.more} ref={root} onBlur={(event) => {
        // A page jump deliberately moves focus to the reading surface, outside the status menu.
        if (event.relatedTarget instanceof Element && event.relatedTarget.hasAttribute("data-work-scroll")) setOpen(false);
      }}>
        <button type="button" className={packageStyles.moreButton} aria-haspopup="true" aria-expanded={open} aria-label={MORE} title={MORE} onClick={() => setOpen(!open)}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /><circle cx="5" cy="12" r="1" /></svg>
        </button>
        <div className={packageStyles.pop} hidden={!open}>
          {chip}
          {children}
          {afterSave}
          {trailing}
        </div>
      </div>
    </footer>
  );
}
