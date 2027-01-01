"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode, type UIEvent } from "react";

import { searchMatcher } from "../../search";
import { formatTime } from "../../i18n/format";
import { SegmentedControl } from "../segmented/SegmentedControl";
import { reducedMotion } from "../../theme/display";
import { RailArt } from "../side-shell/rail-art";
import { RailIcon, type RailIconName } from "../side-shell/rail-icons";
import { arrivalIds, isNewer, joinArrivals, leadsHere, newestAt, shareSeen, type Arrival } from "./arrivals";
import { NotificationToast } from "./NotificationToast";
import { announcement, badgeText, bundleEntries, daysUntil, groupEntries, type Bundle, type NotificationGroup } from "./notification-logic";
import styles from "./NotificationBell.module.css";

/**
 * What a line is about, for its icon. The first five are the kinds the server's inbox has today
 * (assignment_version, deadline_reminder, comment_posted, submission_recorded, course_handover).
 * "questionnaire" is the place kept for questionnaire_opened (SRV #1167, not merged): nothing in the
 * app produces it yet, so no entry of this kind is ever drawn from invented data.
 * "message" is a new message in a conversation of the person (PORUKE-WEB, notifications.conversation-messages.list.get).
 */
export type NotificationKind = "assignment" | "deadline" | "comment" | "submission" | "course" | "questionnaire" | "mentorship" | "message";

const KIND_ICON: Record<NotificationKind, RailIconName> = {
  assignment: "layers", deadline: "calendar", comment: "comment", submission: "submitted", course: "courses", questionnaire: "questionnaire", mentorship: "mentor", message: "comment",
};
const KIND_ORDER: readonly NotificationKind[] = ["message", "deadline", "comment", "submission", "assignment", "course", "questionnaire", "mentorship"];

export type NotificationEntry = {
  id: string;
  /** The line of text, already in the interface language. */
  text: string;
  /** The name of the work or course it is about, as the person already sees it: the short card's second line. */
  about?: string | undefined;
  /** When it came, already formatted. */
  when: string;
  /** Only the hour, already formatted: shown under "Danas" and "Jučer", whose heading already says the day. */
  time?: string | undefined;
  read: boolean;
  /** Where it leads (the work); a plain link, so it works without script too. */
  href: string;
  /** Opaque grouping key when several subjects share one destination. Never rendered. */
  subject?: string;
  /** What it is about; a plain bell when the host does not say. */
  kind?: NotificationKind | undefined;
  /** False when kind only supplies the icon and the server has no mute for this line. */
  canMute?: boolean;
  /** When it came, as an ISO instant: the panel groups by it (Danas, Jučer, Ranije). */
  at?: string | undefined;
  /** The deadline a reminder is about, as an ISO instant, when the host knows it: the line counts the days to it. */
  due?: string | undefined;
  /** False when the server does not keep the archive of this line (an older contract): "…" then offers neither archive, snooze nor restore for it. */
  archivable?: boolean | undefined;
  /** Places the line also leads to (a summary's lists), each a plain link under it, and the name of that list. */
  links?: readonly { readonly text: string; readonly href: string }[] | undefined;
  linksLabel?: string | undefined;
};

/**
 * The archive of the signed-in person as the server keeps it (notifications.archive/restore/snooze/muted-kinds).
 * The host holds the confirmed state and asks the server; the bell only shows it and asks the host to change it.
 * Without it the bell keeps what the person puts away for this visit only: nothing is written to the browser.
 */
export type NotificationArchive = {
  archived: ReadonlySet<string>;
  /** Line id to the moment (ms) it comes back. */
  snoozed: ReadonlyMap<string, number>;
  muted: ReadonlySet<NotificationKind>;
  archive: (ids: readonly string[]) => void;
  snooze: (ids: readonly string[], until: number) => void;
  restore: (ids: readonly string[]) => void;
  /** Mutes (true) or shows again (false) a whole kind. */
  mute: (kind: NotificationKind, muted: boolean) => void;
};

export type NotificationBellLabels = {
  /** Name of the button; the count is added by `buttonWithCount`. */
  button: string;
  buttonWithCount: (unread: number) => string;
  panel: string;
  empty: string;
  unavailable: string;
  /** Said while the first read is on its way (the grey cards carry no words). */
  loading: string;
  unreadMark: string;
  /** Read out when the count changes without a reload. */
  changed: (unread: number) => string;
  /** The panel's heading and the name of its close button. */
  title: string;
  close: string;
  /** The way to the notification settings in the profile. */
  settings: string;
  groups: Record<NotificationGroup, string>;
  /** The views "Sve / Nepročitane / Pročitane / Arhivirano": their name, the words (with counts) and what each shows when empty. */
  filter: string;
  filterAll: string;
  filterUnread: (unread: number) => string;
  filterRead: string;
  filterArchived: (archived: number) => string;
  noneRead: string;
  noneArchived: string;
  /** The chips by kind: their name, the one for every kind and a word for each kind. */
  kindFilter: string;
  kindAll: string;
  kinds: Record<NotificationKind, string>;
  /** Shown instead of the list when the choice is "unread" and nothing is. */
  allRead: string;
  markAll: string;
  /** The name of the tick on one line, from the line's text. */
  markOne: (text: string) => string;
  /** A card holding several lines about the same thing: how many, and the button that opens the rest. */
  count: (n: number) => string;
  showRest: (n: number) => string;
  hideRest: string;
  /** The days to a reminder's deadline (0 is the day itself). */
  dueIn: (days: number) => string;
  /** The close button of the short card, and what it says when several came ("3 nove obavijesti"). */
  toastClose: string;
  toastMany: (n: number) => string;
  /** The button that opens the list in a larger window on the middle of the screen, and the one that puts it back. */
  popOut: string;
  popIn: string;
  /** The "…" of one line, from the line's text, and what it offers: hide this line, stop showing its kind, show it again. */
  more: (text: string) => string;
  hideOne: string;
  /** A kind without a word here (or listed in `unmutable`) offers no "stop showing". */
  muteKind: Partial<Record<NotificationKind, string>>;
  restore: string;
  /** The visible word of the row action that puts a line away for one hour ("Odgodi 1 h"), when given. */
  snooze?: string;
  /** Shown when everything left is archived. */
  hiddenCount: (n: number) => string;
  /** The foot's word after a line goes to the archive, and the button that takes it back, when given. */
  archived?: string;
  undo?: string;
  /** The visible word of the row action "mark read", beside its tick; the tick keeps `markOne` as its name. */
  markWord?: string;
  /** The name of a row action from its visible word and the line's text ("Arhiviraj: …"), so the name holds the word. */
  rowAction?: (word: string, text: string) => string;
  /** The view "Odgođeno" with its count and its empty note; without it a snoozed line stays under the archive. */
  filterSnoozed?: (snoozed: number) => string;
  noneSnoozed?: string;
  /** Under a snoozed line: when it comes back ("Vraća se u 14:30"). */
  returnsAt?: (time: string) => string;
  /** What the polite status says: a line snoozed, a line marked read, and a snoozed line that came back. */
  snoozedSaid?: (time: string) => string;
  readSaid?: string;
  returnedSaid?: string;
  /** The name of the link in the panel's head to the person's conversations (PORUKE-WEB), when the host gives one. */
  messagesPlace?: string;
};

/** Daniel 3. 12.: the archive is a view of its own beside the unread and the read lines; the snoozed lines have one too (DIZ-OBAVIJESTI-RADNJE). */
type View = "all" | "unread" | "read" | "snoozed" | "archived";

export type NotificationBellProps = {
  entries: readonly NotificationEntry[];
  unread: number;
  /** "loading" until the first read is in: grey cards, not "no notifications". */
  status: "ready" | "unavailable" | "loading";
  labels: NotificationBellLabels;
  /** A click on an entry: the host marks it read and leads to the work. */
  onOpenEntry: (entry: NotificationEntry) => void;
  /** Marks a line read without leaving the panel. Call onConfirmed only when that line is confirmed read. */
  onMarkRead?: (entry: NotificationEntry, onConfirmed?: () => void) => void;
  /** "Označi sve pročitanim". */
  onMarkAll?: () => void;
  /** Where the gear in the panel's head leads (the notification settings); no gear without it. */
  settingsHref?: string;
  /** The notification settings themselves: with them the gear opens them in a window over the panel instead of leading away (Daniel 3. 12.). */
  settings?: ReactNode;
  /** Whether the panel starts open (the catalogue and tests). */
  defaultOpen?: boolean;
  /** The moment the groups are counted from (tests and the catalogue pin it). */
  now?: Date;
  /** The server's archive (see NotificationArchive); nothing of it is kept in the browser. */
  archive?: NotificationArchive | undefined;
  /**
   * An opaque id of the signed-in account (never a name, an e-mail or a national id). When it changes, what this visit
   * put away is dropped, so a second person on the same browser does not inherit it.
   */
  owner?: string | undefined;
  /** Kinds the server cannot mute as a whole (a conversation is muted on its own): their lines offer no "stop showing". */
  unmutable?: readonly NotificationKind[];
  /** A link in the panel's head to a place of its own (the person's conversations); its name is also its title. */
  place?: { readonly href: string; readonly label: string } | undefined;
  /** The person's quiet hours last now: a new line changes the number only, with no short card. */
  hushed?: boolean;
};

/**
 * The panel pushes the page aside wherever the page keeps at least 320 px beside it (the shell reads this attribute;
 * Daniel 11. 12.: never over the page). Narrower there is no room for both, so the panel takes the whole screen.
 */
const PAGE_ATTRIBUTE = "data-obavijesti";
const WHOLE_SCREEN_BELOW = "(max-width: 767.98px)";
const CALM = "(prefers-reduced-motion: reduce)";
/** How long a marked line takes to leave the "unread" view. */
const LEAVE_MS = 320;

/** What Tab can reach inside a modal window. */
const TABBABLE = 'summary, a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
/** Alt+N opens and closes the panel from anywhere in the shell. */
const SHORTCUT = "Alt+N";
const ARRIVE_MS = 600;
/** How long "Poništi" stays after a line goes to the archive. */
const UNDO_MS = 6000;

const calm = () => typeof window !== "undefined" && (reducedMotion() || window.matchMedia(CALM).matches);

type Snoozed = ReadonlyMap<string, number>;

/** "Odgodi 1 h": a snoozed line comes back after an hour. */
const SNOOZE_MS = 3_600_000;
/** setTimeout holds delays up to 2^31 - 1 ms. */
const MAX_TIMER_MS = 2_147_483_647;
const OWN_SAID_MS = 2500;

/** The hour and minute a snoozed line comes back, on the Zagreb clock, like every other time in the bell. */
const timeOf = (at: number) => formatTime(at);

type Hidden = { ids: ReadonlySet<string>; kinds: ReadonlySet<NotificationKind> };
const NOTHING_HIDDEN: Hidden = { ids: new Set(), kinds: new Set() };

const hiddenIn = (hidden: Hidden, e: NotificationEntry) => hidden.ids.has(e.id) || (e.canMute !== false && e.kind !== undefined && hidden.kinds.has(e.kind));

/**
 * The bell of the glass rail (WEB-1702, VIZ-OBAVIJESTI): the last place above the avatar, with a blue
 * cut-out badge, and a panel that comes out of the right edge by a mask. The panel holds the choice
 * "Sve / Nepročitane", chips by kind, the lines grouped by day (several about the same thing in one card),
 * a tick on each unread line and "Označi sve pročitanim".
 * The count is in the button's name and a polite live region says when it changes, so a screen reader
 * learns of a new notification without a reload; an unread line carries a word, not only a colour. The
 * live region has no status role: the bell sits in the shell of every page, and the page's own status stays
 * the only one. Esc closes the panel and the focus goes back to the bell. A new line that comes while the
 * panel is closed shows for a moment in a short card (NotificationToast), and the bell sways once.
 */
export function NotificationBell({ entries, unread, status, labels, onOpenEntry, onMarkRead, onMarkAll, settingsHref, settings, defaultOpen = false, now, owner, archive, unmutable = [], place, hushed = false }: NotificationBellProps) {
  const mutable = (k: NotificationKind | undefined): k is NotificationKind => k !== undefined && labels.muteKind[k] !== undefined && !unmutable.includes(k);
  const [open, setOpen] = useState(defaultOpen);
  const [query, setQuery] = useState("");
  // The account contract does not store per-kind quiet-hour exceptions. They expire with this bell.
  const [priority, changePriority] = useState<{ owner: string | undefined; kinds: readonly NotificationKind[] }>({ owner, kinds: [] });
  const important = priority.owner === owner ? priority.kinds : [];
  const [settingsOpen, setSettingsOpen] = useState(false);
  const gear = useRef<HTMLButtonElement>(null);
  const settingsTitle = useId();
  const settingsId = useId();
  const [filter, setFilter] = useState<View>("all");
  const [kind, setKind] = useState<NotificationKind | null>(null);
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const [ring, setRing] = useState(false);
  const [toast, setToast] = useState<Arrival | null>(null);
  const [big, setBig] = useState(false);
  const [whole, setWhole] = useState(false);
  const [localHidden, setLocalHidden] = useState<Hidden>(NOTHING_HIDDEN);
  const [menu, setMenu] = useState<string | null>(null);
  const root = useRef<HTMLSpanElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const refocus = useRef<HTMLElement | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const settingsBox = useRef<HTMLDivElement>(null);
  const toggleNow = useRef<() => void>(() => {});
  const previous = useRef<number | null>(null);
  // When the user marks a line read, the count change that follows must not replace the status of that very action.
  const ownSaidAt = useRef(0);
  const markAction = useRef(0);
  const seen = useRef<Set<string> | null>(null);
  const baseline = useRef(0);
  const hushedNow = useRef(hushed);
  hushedNow.current = hushed;
  const tell = useRef<(ids: readonly string[]) => void>(() => {});
  const userOpened = useRef(false);
  const [said, setSaid] = useState("");
  const panelId = useId();

  const [localSnoozed, setLocalSnoozed] = useState<Snoozed>(new Map());
  const [arrived, setArrived] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    setLocalHidden(NOTHING_HIDDEN);
    setLocalSnoozed(new Map());
    setUndo(null);
  }, [owner]);
  // The server's archive when the host gives it, else this visit's own memory (nothing is written to the browser).
  const hidden: Hidden = archive === undefined ? localHidden : { ids: archive.archived, kinds: archive.muted };
  const snoozed: Snoozed = archive === undefined ? localSnoozed : archive.snoozed;
  const hiddenNow = useRef(hidden);
  hiddenNow.current = hidden;
  const snoozedRef = useRef(snoozed);
  snoozedRef.current = snoozed;
  // A snoozed line comes back by itself: one timer at the nearest end draws the list again and the polite status says so.
  const [wake, setWake] = useState(0);
  useEffect(() => {
    const at = Date.now();
    const ends = [...snoozed.values()].filter((until) => until > at);
    if (ends.length === 0) return undefined;
    const timer = setTimeout(() => {
      setWake((n) => n + 1);
      if (labels.returnedSaid !== undefined) setSaid(labels.returnedSaid);
    }, Math.min(Math.min(...ends) - at + 20, MAX_TIMER_MS));
    return () => clearTimeout(timer);
  }, [snoozed, wake, labels.returnedSaid]);
  const snoozedNow = (e: NotificationEntry, at = Date.now()) => (snoozed.get(e.id) ?? 0) > at;
  const isHidden = (e: NotificationEntry) => hiddenIn(hidden, e) || snoozedNow(e);
  const changeHidden = (next: Hidden) => {
    if (archive === undefined) setLocalHidden(next);
    else {
      const added = [...next.ids].filter((id) => !hidden.ids.has(id));
      const removed = [...hidden.ids].filter((id) => !next.ids.has(id));
      if (added.length > 0) archive.archive(added);
      if (removed.length > 0) archive.restore(removed);
      for (const k of next.kinds) if (!hidden.kinds.has(k)) archive.mute(k, true);
      for (const k of hidden.kinds) if (!next.kinds.has(k)) archive.mute(k, false);
    }
    setMenu(null);
  };
  const changeSnoozed = (next: Snoozed) => {
    if (archive === undefined) setLocalSnoozed(next);
    else {
      const removed = [...snoozed.keys()].filter((id) => !next.has(id));
      if (removed.length > 0) archive.restore(removed);
      const byUntil = new Map<number, string[]>();
      for (const [id, until] of next) if (snoozed.get(id) !== until) byUntil.set(until, [...(byUntil.get(until) ?? []), id]);
      for (const [until, ids] of byUntil) archive.snooze(ids, until);
    }
    setMenu(null);
  };
  // Daniel 3. 12.: what goes to the archive can come straight back; the foot offers "Poništi" for a few seconds.
  // It remembers only what the action itself put away, so taking it back leaves any later change alone.
  const [undo, setUndo] = useState<{ ids: ReadonlySet<string>; snoozedIds: ReadonlySet<string>; kind: NotificationKind | null; note: string } | null>(null);
  const [undoFocused, setUndoFocused] = useState(false);
  const [undoHovered, setUndoHovered] = useState(false);
  useEffect(() => {
    if (!undo || (open && (undoFocused || undoHovered))) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo, open, undoFocused, undoHovered]);
  const offerUndo = (put: { ids?: readonly string[]; snoozedIds?: readonly string[]; kind?: NotificationKind; note?: string }) => {
    if (labels.undo === undefined) return;
    const message = put.note ?? labels.archived ?? "";
    const count = put.ids?.length ?? put.snoozedIds?.length ?? 0;
    const note = count > 1 ? `${message} · ${labels.count(count)}` : message;
    setUndoFocused(false);
    setUndoHovered(false);
    setUndo({
      ids: new Set((put.ids ?? []).filter((id) => !hidden.ids.has(id))),
      snoozedIds: new Set((put.snoozedIds ?? []).filter((id) => !snoozed.has(id))),
      kind: put.kind !== undefined && !hidden.kinds.has(put.kind) ? put.kind : null,
      note,
    });
    if (note !== "") setSaid(note);
  };
  const takeBack = () => {
    if (undo === null) return;
    if (undo.ids.size > 0 || undo.kind !== null) {
      changeHidden({ ids: new Set([...hidden.ids].filter((id) => !undo.ids.has(id))), kinds: new Set([...hidden.kinds].filter((k) => k !== undo.kind)) });
    }
    if (undo.snoozedIds.size > 0) changeSnoozed(new Map([...snoozed].filter(([id]) => !undo.snoozedIds.has(id))));
    setUndo(null);
    heading.current?.focus();
  };
  const snoozeBundle = (bundle: Bundle<NotificationEntry>) => {
    const until = Date.now() + SNOOZE_MS;
    offerUndo({ snoozedIds: [bundle.head.id, ...bundle.rest.map((e) => e.id)], ...(labels.snoozedSaid === undefined ? {} : { note: labels.snoozedSaid(timeOf(until)) }) });
    changeSnoozed(new Map([...snoozed, [bundle.head.id, until], ...bundle.rest.map((e) => [e.id, until] as const)]));
  };
  const hideBundle = (bundle: Bundle<NotificationEntry>) => {
    offerUndo({ ids: [bundle.head.id, ...bundle.rest.map((e) => e.id)] });
    changeHidden({ ids: new Set([...hidden.ids, bundle.head.id, ...bundle.rest.map((e) => e.id)]), kinds: hidden.kinds });
  };
  const muteKind = (k: NotificationKind) => {
    offerUndo({ kind: k });
    changeHidden({ ids: hidden.ids, kinds: new Set([...hidden.kinds, k]) });
  };
  const restore = (bundle: Bundle<NotificationEntry>) => {
    const lines = new Set([bundle.head.id, ...bundle.rest.map((e) => e.id)]);
    if ([...lines].some((id) => snoozed.has(id))) changeSnoozed(new Map([...snoozed].filter(([id]) => !lines.has(id))));
    changeHidden({ ids: new Set([...hidden.ids].filter((id) => !lines.has(id))), kinds: new Set([...hidden.kinds].filter((k) => bundle.head.canMute === false || k !== bundle.head.kind)) });
  };
  // A menu action takes its row (and the menu) out of the list: the focus goes to the nearest line still there,
  // the next ones first, else to the panel's heading, so it never falls to the page behind.
  const focusNearLine = (from: Element) => {
    const row = from.closest("li");
    const links = Array.from(panel.current?.querySelectorAll<HTMLAnchorElement>(`.${styles.entry ?? ""}`) ?? []);
    const at = links.findIndex((a) => row?.contains(a) === true);
    const near = at < 0 ? links : [...links.slice(at + 1), ...links.slice(0, at).reverse()];
    requestAnimationFrame(() => (near.find((a) => a.isConnected) ?? heading.current)?.focus());
  };

  useEffect(() => {
    if (status === "ready") {
      if (Date.now() - ownSaidAt.current > OWN_SAID_MS) setSaid(announcement(previous.current, unread, labels.changed));
      if (previous.current !== null && unread > previous.current && !calm()) setRing(true);
      previous.current = unread;
    }
  }, [unread, status, labels]);

  // What another tab of the person has just shown is not shown here again.
  useEffect(() => {
    const shared = shareSeen((ids, giveWay) => {
      for (const id of ids) seen.current?.add(id);
      if (giveWay) setToast((now) => (now !== null && arrivalIds(now).every((id) => ids.includes(id)) ? null : now));
    });
    tell.current = shared.tell;
    return shared.close;
  }, []);

  // A line not seen before, unread, while the panel is closed: the short card (not on the first read).
  useEffect(() => {
    if (status !== "ready") return;
    if (seen.current === null) {
      seen.current = new Set(entries.map((e) => e.id));
      baseline.current = newestAt(entries);
      return;
    }
    // A line snoozed (here or on another device) says nothing before its time: it is not marked seen, so once the snooze ends it counts as new.
    const asleep = (e: NotificationEntry) => (snoozedRef.current.get(e.id) ?? 0) > Date.now();
    const fresh = entries.filter((e) => !e.read && !seen.current?.has(e.id) && !hiddenIn(hiddenNow.current, e) && !asleep(e) && isNewer(e, baseline.current));
    for (const e of entries) if (!asleep(e)) seen.current.add(e.id);
    const focusing = document.documentElement.dataset.focusQuiet === "true";
    const shown = open ? [] : fresh.filter((e) =>
      (!hushedNow.current || (e.kind !== undefined && important.includes(e.kind))) &&
      !(focusing && (e.kind === "course" || e.kind === "questionnaire")) && !leadsHere(e.href, document.URL));
    if (shown.length > 0) setToast((now) => joinArrivals(now, shown));
    // While the panel is open a new line slides in at its place instead.
    if (fresh.length > 0 && open && !calm()) setArrived(new Set(fresh.map((e) => e.id)));
  }, [entries, status, open, priority]);

  useEffect(() => {
    if (arrived.size === 0) return undefined;
    const timer = setTimeout(() => setArrived(new Set()), ARRIVE_MS);
    return () => clearTimeout(timer);
  }, [arrived]);

  // Alt+N opens and closes the panel from anywhere in the shell.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.code !== "KeyN" || event.defaultPrevented) return;
      event.preventDefault();
      toggleNow.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const close = (toBell: boolean) => {
    setOpen(false);
    setQuery("");
    setBig(false);
    setMenu(null);
    setSettingsOpen(false);
    if (toBell) refocus.current = bell.current;
  };

  const closeSettings = () => {
    setSettingsOpen(false);
    refocus.current = gear.current;
  };

  // Close the innermost layer first, after the click so the same tap cannot reach the page.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      if (settingsOpen) closeSettings();
      else if (menu !== null) {
        panel.current?.querySelector<HTMLButtonElement>(`.${styles.more}[aria-expanded="true"]`)?.focus();
        setMenu(null);
      } else close(true);
    };
    const onDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (menu !== null && !(event.target instanceof Element && event.target.closest(`.${styles.menu}, .${styles.more}, .${styles.rowActions}`))) setMenu(null);
    };
    const onOutside = (event: MouseEvent) => {
      if ((!big && !whole) || !(event.target instanceof Node) || document.querySelector("dialog[open]")) return;
      // A filter reset can remove its own button before the event reaches document.
      const path = event.composedPath();
      if ((panel.current && path.includes(panel.current)) || (bell.current && path.includes(bell.current))) return;
      if (settingsOpen) closeSettings();
      else close(true);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("click", onOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("click", onOutside);
    };
  }, [open, big, whole, menu, settingsOpen]);

  // Whether the window is too narrow to keep the page beside the panel.
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return undefined;
    const query = window.matchMedia(WHOLE_SCREEN_BELOW);
    const update = () => setWhole(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // While the panel is a window over the page or fills the screen, and while the settings window stands over it, the
  // window is modal: the rest of the page is inert and Tab wraps inside it, so the focus cannot slip behind.
  const covers = open && (big || whole);
  const modal = settings !== undefined && settingsOpen ? "settings" : covers ? "panel" : null;
  useEffect(() => {
    const box = modal === "settings" ? settingsBox.current : modal === "panel" ? panel.current : null;
    if (box === null) return undefined;
    const made: Element[] = [];
    for (let node: Element = box; node.parentElement !== null; node = node.parentElement) {
      for (const sibling of node.parentElement.children) {
        // A live region stays out of it: inert would silence "Premješteno u arhivu" while the window is open.
        if (sibling === node || sibling.hasAttribute("inert") || sibling.hasAttribute("aria-live") || sibling.classList.contains(styles.scrim ?? "") || sibling.tagName === "SCRIPT") continue;
        sibling.setAttribute("inert", "");
        made.push(sibling);
      }
    }
    const onTab = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || document.querySelector("dialog[open]")) return;
      const stops = Array.from(box.querySelectorAll<HTMLElement>(TABBABLE)).filter((el) => el.tabIndex >= 0 && !el.matches(":disabled") && el.closest('[inert], [hidden], [aria-hidden="true"]') === null && (el.tagName === "SUMMARY" || !el.closest("details:not([open])")));
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (first === undefined || last === undefined) {
        event.preventDefault();
        return;
      }
      const at = stops.indexOf(document.activeElement as HTMLElement);
      if (event.shiftKey && at <= 0) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (at === -1 || at === stops.length - 1)) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onTab);
    return () => {
      window.removeEventListener("keydown", onTab);
      for (const el of made) el.removeAttribute("inert");
    };
  }, [modal]);

  // Closing a window gives the focus back to the bell or the gear only once the commit has lifted the
  // window's inert from them (the effect above cleans up first); an inert control ignores focus().
  useEffect(() => {
    const target = refocus.current;
    if (target === null) return;
    refocus.current = null;
    target.focus({ preventScroll: true });
  });

  // The page makes room while the panel is open at the side; over the whole page the side bar folds instead ("prozor").
  useEffect(() => {
    const html = document.documentElement;
    if (open) html.setAttribute(PAGE_ATTRIBUTE, big ? "prozor" : "open");
    else html.removeAttribute(PAGE_ATTRIBUTE);
    return () => html.removeAttribute(PAGE_ATTRIBUTE);
  }, [open, big]);

  const toggleBig = () => {
    setBig((was) => !was);
    heading.current?.focus();
  };

  // Opened by the person: the focus goes in, to the heading (the first thing the panel says).
  useEffect(() => {
    if (open && userOpened.current) heading.current?.focus();
  }, [open]);

  const toggle = () => {
    userOpened.current = true;
    setToast(null);
    if (open) close(true);
    else setOpen(true);
  };

  toggleNow.current = toggle;

  const keepFocus = () => {
    // A line that leaves the "unread" view takes the focus with it: the panel's heading keeps it.
    if (filter === "unread") heading.current?.focus();
  };

  // Daniel 3. 12.: like the rail, the scrollbar takes no room while the list stands and shows while it moves.
  const scrollQuiet = useRef<ReturnType<typeof setTimeout> | null>(null);
  const leaveTimers = useRef<Set<ReturnType<typeof setTimeout>>>(new Set());
  useEffect(() => () => {
    if (scrollQuiet.current !== null) clearTimeout(scrollQuiet.current);
    for (const timer of leaveTimers.current) clearTimeout(timer);
  }, []);
  const onBodyScroll = (event: UIEvent<HTMLDivElement>) => {
    const body = event.currentTarget;
    body.dataset.moving = "true";
    if (scrollQuiet.current !== null) clearTimeout(scrollQuiet.current);
    scrollQuiet.current = setTimeout(() => { delete body.dataset.moving; }, 700);
  };

  const unreadOf = (bundle: Bundle<NotificationEntry>) => [bundle.head, ...bundle.rest].filter((e) => !e.read);

  // The tick: in the "unread" view the card slides out and closes its gap before the host marks it.
  const markBundle = (bundle: Bundle<NotificationEntry>, from?: Element) => {
    if (onMarkRead === undefined) return;
    // The success message has no entry name, so it belongs only to the latest click.
    const action = ++markAction.current;
    ownSaidAt.current = 0;
    setSaid((message) => message === labels.readSaid ? "" : message);
    const mark = () => {
      const entries = unreadOf(bundle);
      let remaining = entries.length;
      for (const entry of entries) {
        onMarkRead(entry, () => {
          remaining -= 1;
          if (remaining === 0 && action === markAction.current && labels.readSaid !== undefined) {
            ownSaidAt.current = Date.now();
            setSaid(labels.readSaid);
          }
        });
      }
    };
    // The button leaves with the unread mark: the focus goes to its own line, which stays in every view but "unread".
    const stay = () => {
      const own = from?.closest("li")?.querySelector<HTMLElement>(`.${styles.entry ?? ""}`);
      if (filter !== "unread" && own !== null && own !== undefined) requestAnimationFrame(() => own.focus());
      else keepFocus();
    };
    if (filter !== "unread" || calm()) {
      mark();
      stay();
      return;
    }
    keepFocus();
    setLeaving((was) => new Set([...was, bundle.head.id]));
    const timer = setTimeout(() => {
      leaveTimers.current.delete(timer);
      mark();
      setLeaving((was) => {
        const next = new Set(was);
        next.delete(bundle.head.id);
        return next;
      });
    }, LEAVE_MS);
    leaveTimers.current.add(timer);
  };

  const openBundle = (bundle: Bundle<NotificationEntry>) => {
    close(false);
    onOpenEntry(bundle.head);
    if (onMarkRead !== undefined) for (const e of bundle.rest) if (!e.read) onMarkRead(e);
  };

  const toggleRest = (id: string) => setExpanded((was) => {
    const next = new Set(was);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });

  const today = now ?? new Date();
  const hiddenOnes = entries.filter(isHidden);
  const visible = entries.filter((e) => !isHidden(e));
  // With the view "Odgođeno" the snoozed lines are shown there and the archive keeps only what was archived or muted.
  const availablePriorities = KIND_ORDER.filter(k => important.includes(k) || visible.some(e => e.kind === k));
  const hasSnoozedView = labels.filterSnoozed !== undefined;
  const snoozedOnes = hasSnoozedView ? hiddenOnes.filter((e) => !hiddenIn(hidden, e)) : [];
  const archivedOnes = hasSnoozedView ? hiddenOnes.filter((e) => hiddenIn(hidden, e)) : hiddenOnes;
  const views: readonly View[] = hasSnoozedView ? ["all", "unread", "read", "snoozed", "archived"] : ["all", "unread", "read", "archived"];
  // A view that is gone (the host dropped its words) cannot stay chosen.
  const view: View = views.includes(filter) ? filter : "all";
  const shown = view === "archived" ? archivedOnes : view === "snoozed" ? snoozedOnes : visible;
  const kindsHere = KIND_ORDER.filter((k) => shown.some((e) => e.kind === k));
  const chosenKind = kind !== null && kindsHere.includes(kind) ? kind : null;
  const compact = hasSnoozedView && !big;
  const matches = searchMatcher(query);
  const kept = shown.filter((e) => (chosenKind === null || e.kind === chosenKind) &&
    matches([e.text, e.when, e.kind && labels.kinds[e.kind], ...(e.links ?? []).map(link => link.text)].join(" ")));
  // What is hidden does not call: the bell counts only the unread lines still shown.
  const calling = Math.max(0, unread - hiddenOnes.filter((e) => !e.read).length);
  const badge = badgeText(calling);
  const unreadIn = (k: NotificationKind | null) => shown.filter((e) => !e.read && (k === null || e.kind === k)).length;
  const groups = groupEntries(kept, view === "archived" || view === "snoozed" ? "all" : view, today);
  const viewWord = (v: View) => v === "all" ? labels.filterAll
    : v === "unread" ? labels.filterUnread(visible.filter((e) => !e.read).length)
    : v === "read" ? labels.filterRead
    : v === "snoozed" ? (labels.filterSnoozed?.(snoozedOnes.length) ?? "") : labels.filterArchived(archivedOnes.length);
  const showEntries = visible.length > 0 && groups.length === 0 ? (
    <button type="button" className={styles.markAll} onClick={() => {
      setKind(null);
      setQuery("");
      setFilter("all");
      heading.current?.focus();
    }}>
      <RailIcon name="back" className={styles.icon} />
      {labels.filterAll} {labels.title.toLocaleLowerCase("hr")}
    </button>
  ) : null;
  let order = 0;

  const meta = (entry: NotificationEntry, group: NotificationGroup, read: boolean) => {
    const days = entry.kind === "deadline" && !read ? daysUntil(entry.due, today) : null;
    return (
      <span className={styles.meta}>
        <time className={styles.when} dateTime={entry.at}>{group !== "earlier" && entry.time !== undefined ? entry.time : entry.when}</time>
        {days !== null && days >= 0 ? <span className={styles.due} data-last={days <= 1 ? "true" : "false"}>{labels.dueIn(days)}</span> : null}
        {!read && (
          <span className={styles.fresh}>
            <strong className={styles.unread}>{labels.unreadMark}</strong>
            <span className={styles.dot} aria-hidden="true" />
          </span>
        )}
      </span>
    );
  };

  return (
    <span ref={root} className={styles.root}>
      <button ref={bell} type="button" className={styles.button} aria-haspopup="dialog" aria-expanded={open} aria-controls={panelId}
        aria-label={calling > 0 ? labels.buttonWithCount(calling) : labels.button} aria-keyshortcuts={SHORTCUT} onClick={toggle}
        data-rail-label={labels.button} data-rail-art="bell" data-ring={ring ? "true" : undefined} onAnimationEnd={() => setRing(false)}>
        <span className={styles.ico}>
          <RailArt name="bell" className={styles.art} />
          {badge !== "" && <span className={styles.badge} aria-hidden="true" data-count={badge} />}
        </span>
        <span className={styles.label} aria-hidden="true">{labels.button}</span>
      </button>
      <span aria-live="polite" aria-atomic="true" className={styles.live}>{said}</span>
      {open && big ? <div className={styles.scrim} aria-hidden="true" /> : null}
      <div ref={panel} id={panelId} className={styles.panel} role="dialog" aria-label={labels.panel} aria-modal={covers ? true : undefined}
        data-open={open ? "true" : "false"} data-big={big ? "true" : undefined} inert={!open}>
        <div className={styles.head}>
          <h2 ref={heading} tabIndex={-1} className={styles.title}>{labels.title}</h2>
          <button type="button" className={styles.iconButton} aria-label={big ? labels.popIn : labels.popOut} title={big ? labels.popIn : labels.popOut} onClick={toggleBig}>
            <RailIcon name={big ? "collapse" : "popOut"} className={styles.icon} />
          </button>
          {place !== undefined && place.label !== "" ? (
            <a className={styles.iconButton} href={place.href} aria-label={place.label} title={place.label} onClick={() => close(false)}>
              <RailArt name="comment" className={styles.icon} />
            </a>
          ) : null}
          {settings !== undefined ? (
            <button ref={gear} type="button" className={styles.iconButton} aria-label={labels.settings} title={labels.settings}
              aria-haspopup="dialog" aria-controls={settingsOpen ? settingsId : undefined} aria-expanded={settingsOpen}
              onClick={() => { setMenu(null); setSettingsOpen(true); }}>
              <RailArt name="settings" className={styles.icon} />
            </button>
          ) : settingsHref !== undefined ? (
            <a className={styles.iconButton} href={settingsHref} aria-label={labels.settings} title={labels.settings} onClick={() => close(false)}>
              <RailArt name="settings" className={styles.icon} />
            </a>
          ) : null}
          <button type="button" className={styles.iconButton} aria-label={labels.close} onClick={() => close(true)}>
            <RailIcon name="close" className={styles.icon} />
          </button>
        </div>
        {status === "ready" && entries.length > 0 ? (
          <SegmentedControl slide className={styles.views} label={labels.filter} value={view}
            options={views.map((v) => {
              const word = viewWord(v);
              if (v !== "snoozed" && v !== "archived") return { value: v, label: word };
              const count = v === "snoozed" ? snoozedOnes.length : archivedOnes.length;
              return {
                value: v, title: word, ariaLabel: word,
                label: (
                  <>
                    <span className={styles.viewSymbol} aria-hidden="true" data-count={badgeText(count)}>
                      <RailArt name={v === "snoozed" ? "hourglass" : "archive"} className={styles.icon} />
                    </span>
                    <span className={styles.viewWord}>{word}</span>
                  </>
                ),
              };
            })} onChange={(v) => setFilter(v as View)} />
        ) : null}
        {status === "ready" && entries.length > 0 && hasSnoozedView && (
          <div className={styles.tools}>
            <label>
              <RailIcon name="search" className={styles.icon} />
              <input type="search" aria-label="Pretraži obavijesti" placeholder="Pretraži" value={query}
                onChange={event => { setMenu(null); setQuery(event.target.value); }} />
            </label>
            {compact && kindsHere.length > 1 && <select aria-label={labels.kindFilter} value={chosenKind ?? ""}
              onChange={event => { setMenu(null); setKind(kindsHere.find(k => k === event.target.value) ?? null); }}>
              <option value="">Sve vrste</option>
              {kindsHere.map(k => <option key={k} value={k}>{labels.kinds[k]} ({shown.filter(e => e.kind === k).length})</option>)}
            </select>}
          </div>
        )}
        {status === "ready" && !compact && kindsHere.length > 1 ? (
          <div className={styles.tabs} role="group" aria-label={labels.kindFilter}>
            <button type="button" className={styles.tab} aria-pressed={chosenKind === null} onClick={() => setKind(null)}>
              <span className={styles.tabWord}>{labels.kindAll}</span>
              {unreadIn(null) > 0 ? <sup className={styles.tabCount}>{unreadIn(null)}</sup> : null}
            </button>
            {kindsHere.map((k) => (
              <button key={k} type="button" className={styles.tab} aria-pressed={chosenKind === k} title={big ? undefined : labels.kinds[k]} onClick={() => setKind(chosenKind === k ? null : k)}>
                <RailArt name={KIND_ICON[k]} className={styles.tabIcon} />
                <span className={styles.tabWord}>{labels.kinds[k]}</span>
                {unreadIn(k) > 0 ? <sup className={styles.tabCount}>{unreadIn(k)}</sup> : null}
              </button>
            ))}
          </div>
        ) : null}
        <div className={styles.body} onScroll={onBodyScroll}>
          {status === "unavailable" ? (
            <p className={styles.note}>{labels.unavailable}</p>
          ) : status === "loading" ? (
            <div className={styles.loading}>
              <span className={styles.live}>{labels.loading}</span>
              {[0, 1, 2].map((n) => <span key={n} className={styles.ghost} aria-hidden="true" />)}
            </div>
          ) : entries.length === 0 ? (
            <div className={styles.empty}>
              <RailArt name="bell" className={styles.emptyIcon} />
              <p>{labels.empty}</p>
            </div>
          ) : view === "snoozed" && shown.length === 0 ? (
            <div className={styles.empty}>
              <RailIcon name="hourglass" className={styles.emptyIcon} />
              <p>{labels.noneSnoozed ?? ""}</p>
              {showEntries}
            </div>
          ) : view === "archived" && shown.length === 0 ? (
            <div className={styles.empty}>
              <RailIcon name="archive" className={styles.emptyIcon} />
              <p>{labels.noneArchived}</p>
              {showEntries}
            </div>
          ) : view === "all" && shown.length === 0 ? (
            <p className={styles.note}>{labels.hiddenCount(hiddenOnes.length)}</p>
          ) : groups.length === 0 && query.trim() ? (
            <div className={styles.empty}>
              <p role="status">Nema obavijesti za ovu pretragu.</p>
              <button type="button" className={styles.markAll} onClick={() => {
                setQuery("");
                panel.current?.querySelector<HTMLInputElement>('input[type="search"]')?.focus();
              }}>Očisti pretragu</button>
            </div>
          ) : groups.length === 0 && view === "read" ? (
            <div className={styles.empty}>
              <p>{labels.noneRead}</p>
              {showEntries}
            </div>
          ) : groups.length === 0 ? (
            <div className={styles.empty}>
              <RailIcon name="checks" className={`${styles.emptyIcon} ${styles.readTicks}`} />
              <p>{labels.allRead}</p>
              {showEntries}
            </div>
          ) : (
            groups.map((group) => (
              <section key={group.group} aria-label={labels.groups[group.group]} className={styles.group}>
                <h3 className={styles.groupName}>{labels.groups[group.group]} <span className={styles.groupCount}>{group.entries.length}</span></h3>
                <ul className={styles.list}>
                  {bundleEntries(group.entries).map((bundle) => {
                    const entry = bundle.head;
                    const many = bundle.rest.length > 0;
                    const isOpen = expanded.has(entry.id);
                    const lineHidden = isHidden(entry);
                    const menuOpen = menu === entry.id;
                    const canMuteLine = entry.canMute !== false && mutable(entry.kind);
                    const hasActions = (!bundle.read && onMarkRead !== undefined) || entry.archivable !== false;
                    const folded = compact && !lineHidden && (canMuteLine || hasActions);
                    const groupId = `${panelId}-group-${entry.id}`;
                    const subject = many ? `${entry.text} (${labels.count(bundle.rest.length + 1)})` : entry.text;
                    return (
                      <li key={entry.id} className={styles.item} data-read={bundle.read} data-kind={entry.kind} data-hidden={lineHidden ? "true" : undefined}
                        data-leaving={leaving.has(entry.id) ? "true" : undefined} data-new={arrived.has(entry.id) ? "true" : undefined} style={{ "--i": order++ } as CSSProperties}>
                        <a className={styles.entry} data-read={bundle.read} href={entry.href} onClick={() => openBundle(bundle)}>
                          <span className={styles.kind} aria-hidden="true">
                            <RailArt name={entry.kind !== undefined ? KIND_ICON[entry.kind] : "bell"} className={styles.kindIcon} />
                            {many ? <span className={styles.count}>{bundle.rest.length + 1}</span> : null}
                          </span>
                          <span className={styles.text}>
                            {entry.text}
                            {many ? <span className={styles.live}>{` (${labels.count(bundle.rest.length + 1)})`}</span> : null}
                          </span>
                          {meta(entry, group.group, bundle.read)}
                        </a>
                        {!lineHidden && entry.links !== undefined ? (
                          <ul className={styles.sub} aria-label={entry.linksLabel}>
                            {entry.links.map((link) => (
                              <li key={link.text}>
                                <a className={styles.subEntry} href={link.href} onClick={() => openBundle(bundle)}>
                                  <span className={styles.text}>{link.text}</span>
                                </a>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                        {!lineHidden && (canMuteLine || folded) ? (
                          <span className={styles.actions}>
                            <button type="button" className={styles.more} aria-label={labels.more(entry.text)} aria-expanded={menuOpen}
                              onClick={() => setMenu(menuOpen ? null : entry.id)}>
                              <RailIcon name="dots" className={styles.icon} />
                            </button>
                          </span>
                        ) : null}
                        {menuOpen && !lineHidden && entry.canMute !== false && mutable(entry.kind) ? (
                          <div className={styles.menu}>
                            <button type="button" className={styles.menuItem} onClick={(event) => { focusNearLine(event.currentTarget); if (mutable(entry.kind)) muteKind(entry.kind); }}>
                              <RailIcon name="bellOff" className={styles.icon} />
                              {labels.muteKind[entry.kind]}
                            </button>
                          </div>
                        ) : null}
                        {/* The row's own actions (DIZ-OBAVIJESTI-RADNJE): small words under the line, each named with the line's text. */}
                        <span className={styles.rowActions} hidden={folded && !menuOpen}>
                          {!lineHidden && !bundle.read && onMarkRead !== undefined ? (
                            <button type="button" className={styles.rowAction} aria-label={labels.markWord !== undefined && labels.rowAction !== undefined ? labels.rowAction(labels.markWord, subject) : labels.markOne(subject)} onClick={(event) => markBundle(bundle, event.currentTarget)}>
                              <RailIcon name="check" className={styles.icon} />
                              {labels.markWord ?? null}
                            </button>
                          ) : null}
                          {!lineHidden && entry.archivable !== false && labels.snooze !== undefined ? (
                            <button type="button" className={styles.rowAction} aria-label={labels.rowAction?.(labels.snooze, subject) ?? labels.snooze}
                              onClick={(event) => { focusNearLine(event.currentTarget); snoozeBundle(bundle); }}>
                              <RailIcon name="hourglass" className={styles.icon} />
                              {labels.snooze}
                            </button>
                          ) : null}
                          {!lineHidden && entry.archivable !== false ? (
                            <button type="button" className={styles.rowAction} aria-label={labels.rowAction?.(labels.hideOne, subject) ?? labels.hideOne}
                              onClick={(event) => { focusNearLine(event.currentTarget); hideBundle(bundle); }}>
                              <RailIcon name="archive" className={styles.icon} />
                              {labels.hideOne}
                            </button>
                          ) : null}
                          {lineHidden ? (
                            <>
                              {view === "snoozed" && labels.returnsAt !== undefined && (snoozed.get(entry.id) ?? 0) > 0 ? (
                                <span className={styles.returns}>{labels.returnsAt(timeOf(snoozed.get(entry.id) ?? 0))}</span>
                              ) : null}
                              <button type="button" className={styles.rowAction} aria-label={labels.rowAction?.(labels.restore, subject) ?? labels.restore}
                                onClick={(event) => { focusNearLine(event.currentTarget); restore(bundle); }}>
                                <RailIcon name="back" className={styles.icon} />
                                {labels.restore}
                              </button>
                            </>
                          ) : null}
                        </span>
                        {many ? (
                          <>
                            <button type="button" className={styles.rest} aria-expanded={isOpen} aria-controls={isOpen ? groupId : undefined} onClick={() => toggleRest(entry.id)}>
                              <RailIcon name="chevron" className={styles.restIcon} />
                              {isOpen ? labels.hideRest : labels.showRest(bundle.rest.length)}
                            </button>
                            {isOpen ? (
                              <ul id={groupId} className={styles.sub}>
                                {bundle.rest.map((e) => (
                                  <li key={e.id}>
                                    <a className={styles.subEntry} data-read={e.read} href={e.href} onClick={() => { close(false); onOpenEntry(e); }}>
                                      <span className={styles.text}>{e.text}</span>
                                      {meta(e, group.group, e.read)}
                                    </a>
                                  </li>
                                ))}
                              </ul>
                            ) : null}
                          </>
                        ) : null}
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))
          )}
        </div>
        {undo !== null ? (
          <div className={styles.foot}>
            <span className={styles.undoNote} aria-hidden="true">{undo.note}</span>
            <button type="button" className={styles.markAll} onClick={takeBack}
              onFocus={() => setUndoFocused(true)} onBlur={() => setUndoFocused(false)}
              onMouseEnter={() => setUndoHovered(true)} onMouseLeave={() => setUndoHovered(false)}>
              <RailIcon name="back" className={styles.icon} />
              {labels.undo}
            </button>
          </div>
        ) : status === "ready" && calling > 0 && onMarkAll !== undefined && view !== "archived" && view !== "snoozed" && view !== "read" ? (
          <div className={styles.foot}>
            <button type="button" className={styles.markAll} onClick={() => { onMarkAll(); keepFocus(); }}>
              <RailIcon name="checks" className={styles.icon} />
              {labels.markAll}
            </button>
          </div>
        ) : null}
        {settings !== undefined && settingsOpen ? (
          <div className={styles.settingsLayer} onClick={(event) => { if (event.target === event.currentTarget) closeSettings(); }}>
            <div ref={settingsBox} id={settingsId} className={styles.settingsBox} role="dialog" aria-modal="true" aria-labelledby={settingsTitle}>
              <div className={styles.settingsHead}>
                <h3 id={settingsTitle} className={styles.settingsTitle}>{labels.settings}</h3>
                <button type="button" className={styles.iconButton} aria-label={labels.close} title={labels.close} autoFocus onClick={closeSettings}>
                  <RailIcon name="close" className={styles.icon} />
                </button>
              </div>
              <div className={styles.settingsBody}>
                {settings}
                {hasSnoozedView && availablePriorities.length > 0 && (
                  <details className={styles.priorities}>
                    <summary>Prioriteti ({important.length})</summary>
                    <p>Za odabrane vrste prikaži kratku obavijest u Ducturi i tijekom tihih sati. Odabir vrijedi do ponovnog učitavanja stranice.</p>
                    {availablePriorities.map(k => <label key={k}>
                      <input type="checkbox" checked={important.includes(k)}
                        onChange={event => changePriority({ owner, kinds: event.target.checked
                          ? [...important, k] : important.filter(kind => kind !== k) })} />
                      {labels.kinds[k]}
                    </label>)}
                  </details>
                )}
              </div>
            </div>
          </div>
        ) : null}
      </div>
      {toast !== null ? (
        <NotificationToast
          arrival={toast} icon={toast.kind === "one" && toast.entry.kind !== undefined ? KIND_ICON[toast.entry.kind] : "bell"}
          many={labels.toastMany} closeLabel={labels.toastClose} bell={bell} onGone={() => setToast(null)}
          onShown={(ids) => tell.current(ids)}
          onOpen={() => {
            if (toast.kind === "many") return toggle();
            setToast(null);
            onOpenEntry(toast.entry);
          }}
        />
      ) : null}
    </span>
  );
}
