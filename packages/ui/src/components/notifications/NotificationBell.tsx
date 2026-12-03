"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type UIEvent } from "react";

import { RailArt } from "../side-shell/rail-art";
import { RailIcon, type RailIconName } from "../side-shell/rail-icons";
import { SegmentedControl } from "../segmented/SegmentedControl";
import { announcement, badgeText, groupEntries, type NotificationGroup } from "./notification-logic";
import styles from "./NotificationBell.module.css";

/**
 * What a line is about, for its icon. The first five are the kinds the server's inbox has today
 * (assignment_version, deadline_reminder, comment_posted, submission_recorded, course_handover).
 * "questionnaire" is the place kept for questionnaire_opened (SRV #1167, not merged): nothing in the
 * app produces it yet, so no entry of this kind is ever drawn from invented data.
 */
export type NotificationKind = "assignment" | "deadline" | "comment" | "submission" | "course" | "questionnaire";

const KIND_ICON: Record<NotificationKind, RailIconName> = {
  assignment: "layers", deadline: "calendar", comment: "comment", submission: "submitted", course: "courses", questionnaire: "questionnaire",
};

export type NotificationEntry = {
  id: string;
  /** The line of text, already in the interface language. */
  text: string;
  /** When it came, already formatted. */
  when: string;
  read: boolean;
  /** Where it leads (the work); a plain link, so it works without script too. */
  href: string;
  /** What it is about; a plain bell when the host does not say. */
  kind?: NotificationKind | undefined;
  /** When it came, as an ISO instant: the panel groups by it (Danas, Jučer, Ranije). */
  at?: string | undefined;
};

export type NotificationBellLabels = {
  /** Name of the button; the count is added by `buttonWithCount`. */
  button: string;
  buttonWithCount: (unread: number) => string;
  panel: string;
  empty: string;
  unavailable: string;
  unreadMark: string;
  /** Read out when the count changes without a reload. */
  changed: (unread: number) => string;
  /** The panel's heading and the name of its close button. */
  title: string;
  close: string;
  groups: Record<NotificationGroup, string>;
  /** The "Sve / Nepročitane" choice: its name and the two options (the second with the count). */
  filter: string;
  filterAll: string;
  filterUnread: (unread: number) => string;
  /** Shown instead of the list when the choice is "unread" and nothing is. */
  allRead: string;
  markAll: string;
  /** The name of the tick on one line, from the line's text. */
  markOne: (text: string) => string;
};

export type NotificationBellProps = {
  entries: readonly NotificationEntry[];
  unread: number;
  status: "ready" | "unavailable";
  labels: NotificationBellLabels;
  /** A click on an entry: the host marks it read and leads to the work. */
  onOpenEntry: (entry: NotificationEntry) => void;
  /** The tick of one line: marked read without leaving the panel. */
  onMarkRead?: (entry: NotificationEntry) => void;
  /** "Označi sve pročitanim". */
  onMarkAll?: () => void;
  /** Whether the panel starts open (the catalogue and tests). */
  defaultOpen?: boolean;
  /** The moment the groups are counted from (tests and the catalogue pin it). */
  now?: Date;
};

/** The panel pushes the page aside on a wide screen (the shell reads this attribute); narrower, it floats over it. */
const PAGE_ATTRIBUTE = "data-obavijesti";
const FLOATS_BELOW = "(max-width: 1099.98px)";

/**
 * The bell of the glass rail (WEB-1702, VIZ-OBAVIJESTI): the last place above the avatar, with a blue
 * cut-out badge, and a panel that comes out of the right edge by a mask. The panel holds the choice
 * "Sve / Nepročitane", the lines grouped by day, a tick on each unread line and "Označi sve pročitanim".
 * The count is in the button's name and a polite live region says when it changes, so a screen reader
 * learns of a new notification without a reload; an unread line carries a word, not only a colour. The
 * live region has no status role: the bell sits in the shell of every page, and the page's own status stays
 * the only one. Esc closes the panel and the focus goes back to the bell.
 */
export function NotificationBell({ entries, unread, status, labels, onOpenEntry, onMarkRead, onMarkAll, defaultOpen = false, now }: NotificationBellProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const root = useRef<HTMLSpanElement>(null);
  const bell = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef<number | null>(null);
  const userOpened = useRef(false);
  const [said, setSaid] = useState("");
  const panelId = useId();

  useEffect(() => {
    if (status === "ready") {
      setSaid(announcement(previous.current, unread, labels.changed));
      previous.current = unread;
    }
  }, [unread, status, labels]);

  const close = (toBell: boolean) => {
    setOpen(false);
    if (toBell) bell.current?.focus();
  };

  // Esc closes; on a screen where the panel floats, a press outside it closes too (on a wide one the page stays in use beside it).
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      close(true);
    };
    const onDown = (event: PointerEvent) => {
      if (!window.matchMedia(FLOATS_BELOW).matches) return;
      if (event.target instanceof Node && root.current?.contains(event.target) !== true) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  // The page makes room while the panel is open.
  useEffect(() => {
    const html = document.documentElement;
    if (open) html.setAttribute(PAGE_ATTRIBUTE, "open");
    else html.removeAttribute(PAGE_ATTRIBUTE);
    return () => html.removeAttribute(PAGE_ATTRIBUTE);
  }, [open]);

  // Opened by the person: the focus goes in, to the heading (the first thing the panel says).
  useEffect(() => {
    if (open && userOpened.current) heading.current?.focus();
  }, [open]);

  const toggle = () => {
    userOpened.current = true;
    setOpen((was) => !was);
  };

  const keepFocus = () => {
    // A line that leaves the "unread" view takes the focus with it: the panel's heading keeps it.
    if (filter === "unread") heading.current?.focus();
  };

  // Daniel 3. 12.: like the rail, the scrollbar takes no room while the list stands and shows while it moves.
  const scrollQuiet = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (scrollQuiet.current !== null) clearTimeout(scrollQuiet.current);
  }, []);
  const onBodyScroll = (event: UIEvent<HTMLDivElement>) => {
    const body = event.currentTarget;
    body.dataset.moving = "true";
    if (scrollQuiet.current !== null) clearTimeout(scrollQuiet.current);
    scrollQuiet.current = setTimeout(() => { delete body.dataset.moving; }, 700);
  };

  const badge = badgeText(unread);
  const groups = groupEntries(entries, filter, now ?? new Date());
  let order = 0;
  return (
    <span ref={root} className={styles.root}>
      <button ref={bell} type="button" className={styles.button} aria-haspopup="dialog" aria-expanded={open} aria-controls={panelId}
        aria-label={unread > 0 ? labels.buttonWithCount(unread) : labels.button} onClick={toggle}
        data-rail-label={labels.button} data-rail-art="bell">
        <span className={styles.ico}>
          <RailArt name="bell" className={styles.art} />
          {badge !== "" && <span className={styles.badge} aria-hidden="true">{badge}</span>}
        </span>
        <span className={styles.label} aria-hidden="true">{labels.button}</span>
      </button>
      <span aria-live="polite" aria-atomic="true" className={styles.live}>{said}</span>
      <div id={panelId} className={styles.panel} role="dialog" aria-label={labels.panel} data-open={open ? "true" : "false"} inert={!open}>
        <div className={styles.head}>
          <h2 ref={heading} tabIndex={-1} className={styles.title}>{labels.title}</h2>
          <button type="button" className={styles.iconButton} aria-label={labels.close} onClick={() => close(true)}>
            <RailIcon name="close" className={styles.icon} />
          </button>
        </div>
        {status === "ready" && entries.length > 0 ? (
          <SegmentedControl className={styles.filter} label={labels.filter} value={filter} onChange={(v) => setFilter(v === "unread" ? "unread" : "all")}
            options={[{ value: "all", label: labels.filterAll }, { value: "unread", label: labels.filterUnread(unread) }]} />
        ) : null}
        <div className={styles.body} onScroll={onBodyScroll}>
          {status === "unavailable" ? (
            <p className={styles.note}>{labels.unavailable}</p>
          ) : entries.length === 0 ? (
            <div className={styles.empty}>
              <RailIcon name="bellOff" className={styles.emptyIcon} />
              <p>{labels.empty}</p>
            </div>
          ) : groups.length === 0 ? (
            <p className={styles.note}>{labels.allRead}</p>
          ) : (
            groups.map((group) => (
              <section key={group.group} aria-label={labels.groups[group.group]} className={styles.group}>
                <h3 className={styles.groupName}>{labels.groups[group.group]}</h3>
                <ul className={styles.list}>
                  {group.entries.map((entry) => (
                    <li key={entry.id} className={styles.item} data-read={entry.read} data-kind={entry.kind} style={{ "--i": order++ } as CSSProperties}>
                      <a className={styles.entry} data-read={entry.read} href={entry.href}
                        onClick={() => { setOpen(false); onOpenEntry(entry); }}>
                        <span className={styles.kind} aria-hidden="true">
                          <RailArt name={entry.kind !== undefined ? KIND_ICON[entry.kind] : "bell"} className={styles.kindIcon} />
                        </span>
                        <span className={styles.text}>{entry.text}</span>
                        <span className={styles.meta}>
                          <time className={styles.when} dateTime={entry.at}>{entry.when}</time>
                          {!entry.read && (
                            <span className={styles.fresh}>
                              <strong className={styles.unread}>{labels.unreadMark}</strong>
                              <span className={styles.dot} aria-hidden="true" />
                            </span>
                          )}
                        </span>
                      </a>
                      {!entry.read && onMarkRead !== undefined ? (
                        <button type="button" className={styles.tick} aria-label={labels.markOne(entry.text)}
                          onClick={() => { onMarkRead(entry); keepFocus(); }}>
                          <RailIcon name="check" className={styles.icon} />
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
        {status === "ready" && unread > 0 && onMarkAll !== undefined ? (
          <div className={styles.foot}>
            <button type="button" className={styles.markAll} onClick={() => { onMarkAll(); keepFocus(); }}>
              <RailIcon name="checks" className={styles.icon} />
              {labels.markAll}
            </button>
          </div>
        ) : null}
      </div>
    </span>
  );
}
