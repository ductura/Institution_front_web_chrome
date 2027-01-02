"use client";

import {useRailPreferences} from "./RailPreferences";
import type { LookPanel, ProfilePanel } from "./AccountCenter";
import { cloneElement, Fragment, isValidElement, lazy, Suspense, useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

import { ThemeSwitch } from "../../theme/ThemeSwitch";
import { sideShellHr } from "./messages.hr";
import {
  DRAWER_WIDTH, HINT_DELAY, RAIL_DEFAULT, RAIL_MARKS, RAIL_MAX, RAIL_MIN, badgeText, clampRail, dragWidth, drawerShouldOpen, flipOffset,
  groupStartsOpen, isSnapped, isWide, keyWidth, markHidden, modeForWidth, nextLastWide, railValueText, readMemory, rowFor, settleWidth,
  startWidth, toggledWidth, widthChange, writeMemory, type RailMode,
} from "./rail";
import { pageScale } from "./page-scale";
import { applyDisplay, browserStorage, onDisplayChange, readDisplay, reducedMotion, textScale, type DisplayPrefs } from "../../theme/display";
import { RailArt, railTone } from "./rail-art";
import { DucturaMark, RailIcon, railIconFor, type RailIconName } from "./rail-icons";
import styles from "./SideShell.module.css";

// Keep the account dialog out of the initial editor download.
const AccountCenter = lazy(async () => ({ default: (await import("./AccountCenter")).AccountCenter }));

/**
 * A place of the rail. `group: "more"` puts it in the folded group "Ostalo"; `count` is the number on its
 * badge (nothing for 0) and `tone` its colour (gold by default, blue for information). Neighbouring places
 * with the same `section` sit together under its name (DIZ-IZBORNIK-ULAZI: "Kodiranje" in "Ostalo").
 */
export type SideShellItem = { href: string; label: string; group?: "more"; section?: string; count?: number; tone?: "gold" | "blue" };

/**
 * The person of the avatar menu: the name from the session and the role in words. Daniel 3. 12. (avatar B):
 * the face is a two-tone monogram, or the person's own `photo`; `status` lights its corner (the app words it).
 */
export type SideShellPerson = {
  name: string;
  role: string;
  photo?: string | null;
  status?: { tone: "online" | "busy" | "away"; label: string } | null;
};

const WRITING_PLACE = "/student/nastavi-pisati";
/** The places at the foot of a phone, per role, with their short names (the prototype of 31. 12. 2026.). */
const DOCK: Readonly<Record<string, { label: string; places: readonly (readonly [string, string])[] }>> = {
  student: { label: "Studentska navigacija", places: [["/student/moji-zadaci", "Zadaci"], ["/student/moji-kolegiji", "Kolegiji"], [WRITING_PLACE, "Radni prostor"]] },
  teacher: { label: "Nastavnička navigacija", places: [["/nastavnik/moji-kolegiji", "Kolegiji"], ["/nastavnik/radovi-uz-mentora", "Mentorstvo"], ["/nastavnik/kalendar", "Kalendar"]] },
  admin: { label: "Administratorska navigacija", places: [["/ustanova/pregled", "Pregled"], ["/ustanova/korisnici", "Korisnici"], ["/ustanova/kolegiji", "Kolegiji"]] },
};

/** The words of the rail: the handle, the fold button, the group, the avatar menu, the marks. */
export type SideShellRailText = typeof sideShellHr.rail;

export type SideShellProps = {
  /** "student", "teacher" or "admin"; the teacher's page frame and error mark differ (prototype.css). */
  role?: string | null;
  /** The app's name beside the mark in the wide rail and on a phone ("Ductura"). */
  name: string;
  /** Where the mark leads and its name for assistive technology ("Ductura, studentska početna"). */
  homeHref: string;
  homeLabel: string;
  /**
   * The mark as another control (Daniel 3. 12.: in the app it asks to sign out and then leads to the public home).
   * Gets the class of the mark and its content; without it the mark is a link to `homeHref`.
   */
  brand?: (className: string, content: ReactNode) => ReactNode;
  /** Name of the side bar (aside) and of the navigation inside it. */
  sideLabel: string;
  navLabel: string;
  items: readonly SideShellItem[];
  /**
   * Daniel 3. 12.: the person's own pinned places (at most five), in a group of their own between the
   * main places and "Ostalo". The app pins and unpins them where the work or the course is listed.
   */
  pins?: readonly SideShellItem[];
  /** Daniel 3. 12.: the person moves a pin (dragged, or Alt and an arrow); without it the pins keep their order. */
  onPinMove?: (from: number, to: number) => void;
  /** Daniel 3. 12.: the person unpins a pin from the rail (its close button, or Delete); without it the rail only shows them. */
  onPinRemove?: (index: number) => void;
  /** The href of the item this page belongs to, if any. */
  current?: string;
  /** On a phone the places, the bell and the account stand in a row at the foot of the window instead of the top bar. */
  taskDock?: boolean;
  /** The visible word of the button that opens the navigation up to 640 px ("Izbornik"). */
  menuLabel: string;
  /** Hint on the drawer's theme row (TEMA-1 "Okvir"), e.g. "Promijeni svijetlu ili tamnu temu". */
  themeLabel: string;
  /** The words of the rail's handle and its fold button; Croatian when absent. */
  railText?: SideShellRailText;
  /** VIZ-TRAKA-VAL-A: the avatar of the foot opens the menu of the links, help, the theme and "Odjava". */
  person?: SideShellPerson | null;
  /** The institution's name from the session: under the word in the rail's header, a quiet line in the phone's foot. */
  context?: string | null;
  /** FAK-5: the institution's logo or abbreviation before its name in the rail's header; draws nothing without one. */
  contextMark?: ReactNode;
  /** The profile settings ("Postavke profila"): the first row of the account menu, a quiet link in the phone's foot. */
  profile?: SideShellItem | null;
  railOwner?:string;
  writing?:ReactNode;
  profilePanel?: ProfilePanel | undefined;
  /** The overview of the look in "Sve postavke"; `launch` opens one part of the look panel. */
  lookPanel?: LookPanel | undefined;
  prepareProfile?: (() => void) | undefined;
  settingsCenter?: "preview"|"account";
  /** Quiet links of the foot ("Kako Ductura radi", "Izjava o pristupačnosti"). */
  links?: readonly SideShellItem[];
  /** A help control in the foot; gets the class of the foot's quiet links and, in the account menu, its icon. */
  help?: (linkClass: string, art?: ReactNode) => ReactNode;
  /** The choice of the active space, in the account menu above the links. */
  spaceSwitch?: ReactNode;
  /** Controls that keep their own look, above the foot (e.g. the notification bell). */
  tools?: ReactNode;
  /**
   * The account place at the end of the foot ("Odjava"). A function gets, in the account menu, the class of
   * its last row and its icon; on the phone (undefined, null), so it keeps its own outlined look.
   */
  account?: ReactNode | ((className: string | undefined, art: ReactNode | null) => ReactNode);
  /**
   * VIZ-MOB-TRAKA-1 (Figma 451:975): the page's name, shown at 640 px and below in place of the app's
   * name, in one row of 56 px with the back link, the tools and "⋯" (the menu).
   */
  title?: string | null;
  /** Where the back link of that row leads and its name ("Natrag: Moji kolegiji"); none on the role's home. */
  back?: SideShellItem | null;
  /** The prototype's .main.narrow (640 px; 680 px for the teacher). */
  narrow?: boolean;
  /** A page of pictures (N-10): up to 1400 px instead of the reading width. */
  broad?: boolean;
  /** The page keeps the window's scale (1): it scales itself (the work surfaces, until ED-TECNA-LJESTVICA). */
  fixedScale?: boolean;
  /** The page brings its own `<main id="sadrzaj">` (the workspace). */
  ownMain?: boolean;
  /** Id of the side bar that the menu button controls. */
  navId?: string;
  /**
   * The element of the page frame: "main" (the app) or "div" (the catalogue,
   * which has a main of its own, so it shows the same frame without a second landmark).
   */
  frame?: "main" | "div";
  children: ReactNode;
};

function localStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

type Flyout = { label: string; art: RailIconName; y: number; height: number; num: string };

// The small icon in the flyout, light on the deep tone of the place (izlet 6, Daniel 3. 12.).
const IZLET_ART = ["rgba(255, 255, 255, 0.55)", "#fff"] as const;

/** The badge: a number in a cut-out of the glass; a changing number fades from the old to the new. */
function Badge({ count, tone, className }: { count: number; tone: "gold" | "blue"; className: string }) {
  const text = badgeText(count);
  const last = useRef(text);
  const [prev, setPrev] = useState<string | null>(null);
  const [on, setOn] = useState(true);
  useEffect(() => {
    if (last.current === text) return undefined;
    setPrev(last.current);
    last.current = text;
    setOn(false);
    const frame = window.requestAnimationFrame(() => setOn(true));
    const done = window.setTimeout(() => setPrev(null), 260);
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(done);
    };
  }, [text]);
  if (text === "") return null;
  return (
    <span className={className} data-tone={tone} aria-hidden="true">
      {prev !== null && prev !== "" ? <span data-num="old" data-on="false">{prev}</span> : null}
      <span data-num="new" data-on={on ? "true" : "false"}>{text}</span>
    </span>
  );
}

/** The tones of the pins, in order: the rail's four and the blue of its badges. */
const PIN_TONES = ["indigo", "teal", "coral", "amber", "blue"] as const;

/** The letters of the avatar: the first letters of the first and the last word of the name. */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/u).filter((word) => word !== "");
  if (words.length === 0) return "";
  const first = [...(words[0] ?? "")][0] ?? "";
  const last = words.length > 1 ? [...(words[words.length - 1] ?? "")][0] ?? "" : "";
  return (first + last).toLocaleUpperCase("hr");
}

/** The avatar's face: the own photo, else the initials on the teal pair, else the two-tone person; the status in its corner. */
function Face({ person, large = false }: { person: SideShellPerson | null; large?: boolean }) {
  const [broken, setBroken] = useState(false);
  const photo = person?.photo && !broken ? person.photo : null;
  const letters = person !== null ? initialsOf(person.name) : "";
  return (
    <span className={styles.face} data-size={large ? "large" : undefined} data-kind={photo !== null ? "photo" : letters !== "" ? "mono" : undefined} aria-hidden="true">
      {photo !== null ? <img src={photo} alt="" onError={() => setBroken(true)} /> : letters !== "" ? letters : <RailArt name="person" />}
      {person?.status ? <span className={styles.status} data-tone={person.status.tone} /> : null}
    </span>
  );
}

/**
 * The left glass rail (VIZ-TRAKA-STAKLO, approved prototype koncepti/staklo-2/traka.html). From 1100 px
 * it is a rail of 64 / 232 / 300 px that the person drags by its handle (and keeps), from 641 px a narrow
 * rail that opens over the page, up to 640 px a drawer behind "Izbornik" with an edge swipe. The page
 * stays in `<main id="sadrzaj">`. Server and first render are the same at every width: the width comes
 * from CSS until the page has mounted, then from the state below.
 */
export function SideShell({
  taskDock = false, role = null, name, homeHref, homeLabel, brand, sideLabel, navLabel, items, current, menuLabel, themeLabel, railText = sideShellHr.rail,
  pins = [], onPinMove, onPinRemove, context = null, contextMark = null, person = null, railOwner, writing, settingsCenter, profilePanel, lookPanel, prepareProfile, profile = null, links = [], help, spaceSwitch, tools, account, title = null, back = null, narrow = false, broad = false, fixedScale = false, ownMain = false, navId = "bocna-navigacija", frame = "main", children,
}: SideShellProps) {
  const dock = taskDock && role ? DOCK[role] : undefined;
  const taskHome = dock !== undefined && !!settingsCenter && !!profile && !!tools && items.length > 0;
  /** On a phone: the account menu alone, opened from the dock, without the drawer it stands in. */
  const [sheet, setSheet] = useState(false);
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<RailMode>("desktop");
  const [width, setWidth] = useState(RAIL_DEFAULT);
  const [lastWide, setLastWide] = useState(RAIL_DEFAULT);
  const [dragging, setDragging] = useState(false);
  const [flyout, setFlyout] = useState<Flyout | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(()=>{
    if(menuOpen&&settingsCenter==="account")prepareProfile?.();
  },[menuOpen,settingsCenter,prepareProfile]);
  const dockProfile = useRef<HTMLButtonElement>(null);
  const restoreDockFocus = useRef(false);
  const [center,showCenter]=useState(false);
  const [centerStart,startCenter]=useState(0);
  const [centerBeside,setBeside]=useState(false);
  const [helpOpen,setHelpOpen]=useState(false);
  const openCenter=(category=0,beside=false)=>{setOpen(false);setMenuOpen(false);startCenter(category);setBeside(beside);showCenter(true);};
  const openLook=(section="")=>{setMenuOpen(false);setOpen(false);window.dispatchEvent(new CustomEvent("ductura:appearance",{detail:section}));};
  useEffect(() => {
    if (!settingsCenter || !profile) return;
    const visit = (event: Event) => {
      if (event.defaultPrevented || document.querySelector("dialog[open]")) return;
      event.preventDefault();
      if (center) return; // Closing the appearance panel resumes the suspended center.
      if (settingsCenter === "account") prepareProfile?.();
      openCenter(0, true);
    };
    // A tool that works on the page itself (moving parts, picking an element) needs the window out of the way.
    const leave = () => showCenter(false);
    window.addEventListener("ductura:settings-center", visit);
    window.addEventListener("ductura:settings-leave", leave);
    return () => {
      window.removeEventListener("ductura:settings-center", visit);
      window.removeEventListener("ductura:settings-leave", leave);
    };
  }, [center, settingsCenter, profile, prepareProfile]);
  useEffect(() => {
    const dismiss = () => { setOpen(false); setMenuOpen(false); };
    window.addEventListener("ductura:appearance", dismiss);
    return () => window.removeEventListener("ductura:appearance", dismiss);
  }, []);
  const [hint, setHint] = useState(false);
  const [move, setMove] = useState<"widen" | "narrow">("widen");
  const prefs=useRailPreferences(railOwner,role,items,current);
  const moreItems = prefs.more;
  const mainItems = prefs.primary;
  const [groupOpen, setGroupOpen] = useState(() => groupStartsOpen(moreItems.map((item) => item.href), current));
  const insideMore=moreItems.some(item=>current === item.href);
  useEffect(()=>{
    if(prefs.loaded)setGroupOpen(moreItems.length>0&&(prefs.savedGroup?prefs.prefs.more:insideMore));
  },[prefs.loaded,current,insideMore,role,railOwner]);
  const shellRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const avatarRef = useRef<HTMLDivElement>(null);
  const avatarButton = useRef<HTMLButtonElement>(null);
  const menuFocus = useRef<"first" | "last" | null>(null);
  const hintTimer = useRef<number | undefined>(undefined);
  const pageLeft = useRef<number | null>(null);
  const groupId = useId();
  const menuId = useId();
  const menu = useRef<HTMLButtonElement>(null);
  const focusDrawer = useRef(false);
  const modeRef = useRef<RailMode>("desktop");
  const widthRef = useRef(RAIL_DEFAULT);
  const lastWideRef = useRef(RAIL_DEFAULT);
  const drag = useRef<{ x: number; start: number } | null>(null);
  const swipe = useRef<{ x: number; y: number; t: number; lastX: number; lastT: number; velocity: number; active: boolean } | null>(null);
  const flyoutTimer = useRef<number | undefined>(undefined);
  const flyoutShown = useRef(false);

  const wide = isWide(width);
  const mobile = mode === "mobile";
  const docked = taskHome && mobile;
  // On a tablet the wide rail floats over the page; the column of the page stays 64 px.
  const floating = mode === "tablet" && wide;

  const apply = useCallback((next: number) => {
    const direction = widthChange(widthRef.current, next);
    if (direction !== "none") setMove(direction);
    widthRef.current = next;
    setWidth(next);
  }, []);

  // The window decides the mode; the desktop starts from the memory, a tablet and a phone narrow.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1100px)");
    const tablet = window.matchMedia("(min-width: 641px)");
    // Portrait tablet means a touch screen: a narrow, tall desktop window keeps the side rail.
    const portrait = window.matchMedia("(min-width: 760px) and (max-width: 1100px) and (orientation: portrait) and (pointer: coarse), (max-width: 960px) and (max-height: 500px) and (pointer: coarse)");
    const read = () => {
      const next = taskHome && portrait.matches ? "mobile" : modeForWidth(desktop.matches ? 1100 : tablet.matches ? 641 : 0);
      // Crossing the drawer breakpoint moves the avatar between the drawer and the rail.
      if ((next === "mobile") !== (modeRef.current === "mobile")) {
        const active = document.activeElement;
        if (active && avatarRef.current?.contains(active) && !active.closest('dialog, [role="dialog"]')) {
          const hiddenAvatar = next === "mobile" && active.closest('aside[data-here="true"]');
          (hiddenAvatar ? menu : avatarButton).current?.focus({ preventScroll: true });
        }
        setMenuOpen(false);
      }
      if (next !== modeRef.current || !ready) {
        modeRef.current = next;
        setMode(next);
        const memory = readMemory(localStore());
        const start = startWidth(next, memory);
        apply(start);
        const remembered = memory !== null && isWide(memory.width) ? memory.width : RAIL_DEFAULT;
        lastWideRef.current = remembered;
        setLastWide(remembered);
      }
      if (next !== "mobile") setOpen(false);
      setReady(true);
    };
    read();
    desktop.addEventListener("change", read);
    tablet.addEventListener("change", read);
    portrait.addEventListener("change", read);
    return () => {
      desktop.removeEventListener("change", read);
      tablet.removeEventListener("change", read);
      portrait.removeEventListener("change", read);
    };
    // `ready` only decides the first run; the listeners must not be re-bound by it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apply, taskHome]);

  // DIZ-TECNA-LJESTVICA: the window decides the scale of the whole shell (page-scale.ts). Pointer and box
  // positions arrive in window px; inside the zoomed shell they are divided by the scale (`scaleRef`).
  const [scale, setScale] = useState(1);
  const scaleRef = useRef(1);
  useEffect(() => {
    const measure = () => setScale(pageScale(window.innerWidth, window.innerHeight));
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);
  // STU-POSTAVKE-PRIKAZA: the person's text size multiplies that scale; the other display settings go on <html>.
  const [text, setText] = useState(1);
  useEffect(() => {
    const follow = (prefs: DisplayPrefs) => {
      applyDisplay(document.documentElement, prefs);
      setText(textScale(prefs));
    };
    follow(readDisplay(browserStorage));
    return onDisplayChange(follow);
  }, []);

  const hideFlyout = useCallback(() => {
    window.clearTimeout(flyoutTimer.current);
    flyoutShown.current = false;
    setFlyout(null);
  }, []);

  const closeFloating = useCallback(() => {
    apply(RAIL_MIN);
  }, [apply]);

  // Keyboard activation skips the toolbar and lands on the current visible destination.
  useEffect(() => {
    if (!open || !focusDrawer.current) return;
    focusDrawer.current = false;
    const links = Array.from(navRef.current?.querySelectorAll<HTMLAnchorElement>("a[href]") ?? [])
      .filter(link => !link.closest("[inert]"));
    (links.find(link => link.getAttribute("aria-current") === "page") ?? links[0])?.focus();
  }, [open]);

  // Esc, in the prototype's order: the flyout, the wide rail floating on a tablet, the drawer.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (flyoutShown.current) {
        hideFlyout();
      } else if (menuOpen) {
        setMenuOpen(false);
        avatarButton.current?.focus();
      } else if (floating) {
        closeFloating();
      } else if (open) {
        setOpen(false);
        menu.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, floating, menuOpen, hideFlyout, closeFloating]);

  useEffect(() => () => {
    window.clearTimeout(flyoutTimer.current);
    window.clearTimeout(hintTimer.current);
  }, []);

  // A menu opened from the keyboard puts the focus on its first or last row once it is no longer inert.
  useEffect(() => {
    if (!menuOpen || menuFocus.current === null) return;
    const rows = avatarRef.current?.querySelector(`#${CSS.escape(menuId)}`)?.querySelectorAll<HTMLElement>("a[href], button:not([disabled])");
    const row = menuFocus.current === "first" ? rows?.item(0) : rows?.item(rows.length - 1);
    menuFocus.current = null;
    row?.focus();
  }, [menuOpen]);

  // The dock's account menu stands alone: when it closes, the drawer around it closes too.
  useEffect(() => {
    if (!sheet || (menuOpen && open)) return;
    setSheet(false);
    setMenuOpen(false);
    setOpen(false);
    restoreDockFocus.current = true;
  }, [sheet, menuOpen, open]);

  // The dock inherits the aside's delayed visibility. A hidden button rejects focus
  // even after React has committed the closed sheet. Reduced motion may skip the delay.
  useLayoutEffect(() => {
    if (!restoreDockFocus.current || sheet || open) return;
    restoreDockFocus.current = false;
    const button = dockProfile.current;
    const side = button?.closest("aside");
    if (!button || !side || document.querySelector("dialog[open]")) return;
    const restore = () => {
      if (!document.querySelector("dialog[open]")) button.focus({ preventScroll: true });
    };
    if (getComputedStyle(button).visibility === "visible") {
      restore();
      return;
    }
    const onVisible = (event: TransitionEvent) => {
      if (event.target !== side || event.propertyName !== "visibility") return;
      side.removeEventListener("transitionend", onVisible);
      // A person who moved to another control while the dock returned keeps that focus.
      if (document.activeElement === document.body || side.contains(document.activeElement)) restore();
    };
    side.addEventListener("transitionend", onVisible);
    return () => side.removeEventListener("transitionend", onVisible);
  }, [sheet, open]);

  // The avatar menu closes with a press outside it.
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onDown = (event: PointerEvent) => {
      if (event.target instanceof Node && avatarRef.current?.contains(event.target) !== true) {
        // The quick look stands on the other side: on a wide screen both stay open, as in the prototype.
        if ((window.innerWidth >= 760 || window.innerHeight >= 490) && event.target instanceof Element && event.target.closest(".quickAppearance")) return;
        setMenuOpen(false);
      }
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [menuOpen]);

  /** A width the person chose: kept in the state, and on the desktop in the memory. */
  const commit = (next: number) => {
    const last = nextLastWide(next, lastWideRef.current);
    lastWideRef.current = last;
    setLastWide(last);
    apply(next);
    writeMemory(localStore(), modeRef.current, { width: last, wide: isWide(next) });
  };

  useEffect(()=>{
    if(!prefs.prefs.fold||mode!=="desktop"||dragging||menuOpen||prefs.modal||center)return;
    const side=shellRef.current?.querySelector("aside");
    if(!side)return;
    let timer:number|undefined;
    function enter(){window.clearTimeout(timer);if(!isWide(widthRef.current))apply(lastWideRef.current);}
    function leave(){
      window.clearTimeout(timer);
      timer=window.setTimeout(()=>{
        if(!side?.matches(":hover,:focus-within")&&!document.querySelector("dialog[open]"))apply(RAIL_MIN);
      },450);
    }
    leave();
    side.addEventListener("mouseenter",enter);side.addEventListener("focusin",enter);
    side.addEventListener("mouseleave",leave);side.addEventListener("focusout",leave);
    return ()=>{
      window.clearTimeout(timer);
      side.removeEventListener("mouseenter",enter);side.removeEventListener("focusin",enter);
      side.removeEventListener("mouseleave",leave);side.removeEventListener("focusout",leave);
    };
  },[prefs.prefs.fold,mode,dragging,menuOpen,!!prefs.modal,center,apply]);

  // "[" folds or widens the rail, like the fold button (Daniel 3. 12.). Only while the focus is in the side
  // bar (WCAG 2.1.4: a one-key shortcut must not fire from the page), and never while the person is typing.
  const onSideKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (event.key !== "[" || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
    const target = event.target;
    if (target instanceof Element && target.closest("input, textarea, select, [contenteditable]:not([contenteditable='false']), [role='textbox']") !== null) return;
    if (!rail || mobile) return;
    event.preventDefault();
    commit(toggledWidth(widthRef.current, lastWideRef.current));
  };

  // Following a link of the side bar closes it (the page changes in place); a floating rail folds again.
  const closeOnLink = (event: { target: EventTarget }) => {
    if (event.target instanceof Element && event.target.closest("a[href]") !== null) {
      setOpen(false);
      setMenuOpen(false);
      if (floating) closeFloating();
    }
  };

  const onHandleDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, start: widthRef.current };
    hideFlyout();
    window.clearTimeout(hintTimer.current);
    setHint(false);
    setDragging(true);
  };
  // The hint at the handle comes after the pointer has rested on it for HINT_DELAY.
  const onHandleEnter = () => {
    if (drag.current !== null) return;
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setHint(true), HINT_DELAY);
  };
  const onHandleLeave = () => {
    window.clearTimeout(hintTimer.current);
    setHint(false);
  };
  const onHandleMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current === null) return;
    apply(dragWidth(drag.current.start, (event.clientX - drag.current.x) / scaleRef.current));
  };
  const onHandleUp = () => {
    if (drag.current === null) return;
    drag.current = null;
    setDragging(false);
    commit(settleWidth(widthRef.current));
  };
  const onHandleKey = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const next = event.key === "Enter" ? toggledWidth(widthRef.current, lastWideRef.current) : keyWidth(widthRef.current, event.key, event.shiftKey);
    if (next === null) return;
    event.preventDefault();
    commit(next);
  };

  // The flyout of the narrow rail: the label of the item, after a short wait (shorter if one is open).
  const showFlyout = (label: string, art: RailIconName, element: HTMLElement, immediate = false, num = "") => {
    if (wide || mobile || dragging) return;
    window.clearTimeout(flyoutTimer.current);
    const show = () => {
      const box = element.getBoundingClientRect();
      flyoutShown.current = true;
      setFlyout({ label, art, y: box.top / scaleRef.current, height: box.height / scaleRef.current, num });
    };
    if (immediate) show();
    else flyoutTimer.current = window.setTimeout(show, flyoutShown.current ? 60 : 150);
  };
  const leaveFlyout = () => {
    window.clearTimeout(flyoutTimer.current);
    flyoutTimer.current = window.setTimeout(hideFlyout, 200);
  };
  const flyoutEvents = (label: string, art: RailIconName, num = "") => ({
    onPointerEnter: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType !== "touch") showFlyout(label, art, event.currentTarget, false, num);
    },
    onPointerLeave: leaveFlyout,
    onFocus: (event: { currentTarget: HTMLElement }) => {
      let visible = false;
      try {
        visible = event.currentTarget.matches(":focus-visible");
      } catch {
        // An engine without :focus-visible shows no flyout on focus.
      }
      if (visible) showFlyout(label, art, event.currentTarget, true, num);
    },
    onBlur: hideFlyout,
  });
  // The tools in the foot (the bell) name themselves with data-rail-label and data-rail-art.
  const toolOf = (target: EventTarget | null) =>
    target instanceof Element ? target.closest<HTMLElement>("[data-rail-label]") : null;
  const toolEvents = {
    onPointerOver: (event: ReactPointerEvent<HTMLElement>) => {
      const tool = toolOf(event.target);
      if (tool === null || event.pointerType === "touch" || tool.getAttribute("aria-expanded") === "true") return;
      if (event.relatedTarget instanceof Node && tool.contains(event.relatedTarget)) return;
      showFlyout(tool.dataset.railLabel ?? "", (tool.dataset.railArt ?? "bell") as RailIconName, tool);
    },
    onPointerLeave: leaveFlyout,
    onFocus: (event: { target: EventTarget }) => {
      const tool = toolOf(event.target);
      if (tool !== null && tool === event.target) flyoutEvents(tool.dataset.railLabel ?? "", (tool.dataset.railArt ?? "bell") as RailIconName).onFocus({ currentTarget: tool });
    },
    onBlur: hideFlyout,
    onClickCapture: hideFlyout,
  };
  // Arrow keys, Home and End move between the rows of a list; the rows are the focusable ones not inside an inert part.
  const moveRow = (event: ReactKeyboardEvent<HTMLElement>, selector: string) => {
    const rows = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(selector)).filter((row) => row.closest("[inert]") === null);
    const next = rowFor(event.key, rows.indexOf(document.activeElement as HTMLElement), rows.length);
    if (next === null) return false;
    event.preventDefault();
    rows[next]?.focus();
    return true;
  };
  // Daniel 3. 12.: a pin moves with Alt and an arrow and leaves with Delete; the rail says where it went.
  const pinOf = (target: EventTarget) => {
    const at = target instanceof HTMLElement ? target.closest<HTMLElement>("[data-pin]") : null;
    return at === null ? null : Number(at.dataset.pin);
  };
  const onPinKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    const index = pinOf(event.target);
    if (index === null || pins[index] === undefined) return false;
    const href = pins[index].href;
    if (event.altKey && (event.key === "ArrowUp" || event.key === "ArrowDown") && onPinMove) {
      event.preventDefault();
      const to = index + (event.key === "ArrowUp" ? -1 : 1);
      if (to < 0 || to >= pins.length) return true;
      focusPin.current = href;
      onPinMove(index, to);
      setPinSay(`${pins[index].label}, ${railText.pinPlace} ${to + 1} ${railText.pinOf} ${pins.length}`);
      return true;
    }
    if (event.key === "Delete" && onPinRemove) {
      event.preventDefault();
      unpinAt(index);
      return true;
    }
    return false;
  };
  const unpinAt = (index: number) => {
    const pin = pins[index];
    if (!pin || !onPinRemove) return;
    focusPin.current = pins[index + 1]?.href ?? pins[index - 1]?.href ?? "";
    onPinRemove(index);
    setPinSay(`${railText.unpinned}: ${pin.label}`);
  };
  const onNavKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    if (onPinKey(event)) return;
    if (event.key === "Escape" && groupOpen) {
      event.preventDefault();
      hideFlyout();
      setGroupOpen(false);prefs.remember(false);
      event.currentTarget.querySelector<HTMLElement>(`.${styles.groupTitle}`)?.focus();
      return;
    }
    moveRow(event, `a[href], .${styles.groupTitle}`);
  };
  const onMenuKey = (event: ReactKeyboardEvent<HTMLElement>) => {
    // A dialog opened from the menu (sign-out, problem report) keeps its own keys: Esc closes the dialog, arrows move in its fields.
    if (event.defaultPrevented || (event.target instanceof Element && event.target.closest("dialog") !== null)) return;
    if (event.key === "Escape") {
      event.preventDefault();
      setMenuOpen(false);
      avatarButton.current?.focus();
      return;
    }
    moveRow(event, "a[href], button:not([disabled])");
  };

  // The phone's edge swipe: from the left edge, mostly sideways, opens the drawer on a fast flick or past the half.
  const onEdgeDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    swipe.current = { x: event.clientX, y: event.clientY, t: event.timeStamp, lastX: event.clientX, lastT: event.timeStamp, velocity: 0, active: false };
  };
  const onEdgeMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    if (s === null) return;
    const dx = event.clientX - s.x;
    const dy = event.clientY - s.y;
    if (!s.active) {
      if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy)) return;
      s.active = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    const dt = event.timeStamp - s.lastT;
    if (dt > 0) s.velocity = (event.clientX - s.lastX) / dt;
    s.lastX = event.clientX;
    s.lastT = event.timeStamp;
  };
  const onEdgeUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    const s = swipe.current;
    swipe.current = null;
    if (s === null || !s.active) return;
    if (drawerShouldOpen(Math.min(1, Math.max(0, (event.clientX - s.x) / DRAWER_WIDTH)), s.velocity)) setOpen(true);
  };

  const rail = ready && !mobile;

  // Notifications over the whole page fold a wide rail to the left and give it back after (Daniel 3. 12.); the memory is not touched.
  const foldedFor = useRef<number | null>(null);
  useEffect(() => {
    if (!rail) return undefined;
    const html = document.documentElement;
    const check = () => {
      const whole = html.getAttribute("data-obavijesti") === "prozor";
      if (whole && foldedFor.current === null && isWide(widthRef.current)) {
        foldedFor.current = widthRef.current;
        apply(RAIL_MIN);
      } else if (!whole && foldedFor.current !== null) {
        if (!isWide(widthRef.current)) apply(foldedFor.current);
        foldedFor.current = null;
      }
    };
    const watch = new MutationObserver(check);
    watch.observe(html, { attributes: true, attributeFilter: ["data-obavijesti"] });
    return () => watch.disconnect();
  }, [rail, apply]);

  const sideNow = rail ? (mode === "desktop" ? clampRail(width) : RAIL_MIN) : 0;

  // FLIP of the page: the grid snaps to the new width, the page starts where it was and glides to its place.
  useLayoutEffect(() => {
    const page = shellRef.current?.querySelector<HTMLElement>("[data-page]");
    if (!page) return;
    const left = page.getBoundingClientRect().left;
    const before = pageLeft.current;
    pageLeft.current = left;
    if (before === null || dragging || typeof page.animate !== "function") return;
    const dx = flipOffset(before, left) / scaleRef.current;
    if (dx === 0 || Math.abs(dx) > 400) return;
    // Without matchMedia the page still glides (reducedMotion never throws).
    if (reducedMotion()) return;
    page.animate([{ transform: `translateX(${dx}px)` }, { transform: "none" }], { duration: 220, easing: "cubic-bezier(.4,0,.2,1)" });
  }, [sideNow, dragging]);

  // The glow behind the open place slides from one item to the next (the first time it only appears).
  useLayoutEffect(() => {
    const nav = navRef.current;
    if (!nav) return undefined;
    const here = nav.querySelector<HTMLElement>('a[aria-current="page"]');
    if (!here || here.closest("[inert]") !== null) {
      nav.removeAttribute("data-glow");
      return undefined;
    }
    // The place's top within the nav, through the views it sits in (offsets ignore their slide).
    let y = 0;
    for (let at: HTMLElement | null = here; at !== null && at !== nav; at = at.offsetParent as HTMLElement | null) y += at.offsetTop;
    nav.style.setProperty("--glow-y", `${y}px`);
    nav.style.setProperty("--glow-h", `${here.offsetHeight}px`);
    nav.dataset.glow = "on";
    const frame = window.requestAnimationFrame(() => { nav.dataset.settled = "true"; });
    return () => window.cancelAnimationFrame(frame);
  }, [current, items, pins, groupOpen, ready, rail, wide, prefs.prefs]);
  // Daniel 3. 12.: when the places scroll, the edge they scroll past fades, so the rail stays quiet.
  const fadeEdges = () => {
    const nav = navRef.current;
    if (!nav) return;
    const edges = [nav.scrollTop > 1 ? "top" : "", nav.scrollTop + nav.clientHeight < nav.scrollHeight - 1 ? "bottom" : ""].filter(Boolean);
    if (edges.length > 0) nav.dataset.fade = edges.join(" ");
    else delete nav.dataset.fade;
  };
  useLayoutEffect(() => {
    fadeEdges();
    window.addEventListener("resize", fadeEdges);
    return () => window.removeEventListener("resize", fadeEdges);
  });
  // A moved or removed pin keeps the focus in the group (moving a focused node in the page drops its focus).
  const focusPin = useRef<string | null>(null);
  const [pinSay, setPinSay] = useState("");
  const [dragPin, setDragPin] = useState<number | null>(null);
  const [dropPin, setDropPin] = useState<number | null>(null);
  useEffect(() => {
    const href = focusPin.current;
    const nav = navRef.current;
    if (href === null || !nav) return;
    focusPin.current = null;
    const next = href === "" ? null : nav.querySelector<HTMLElement>(`a[data-pin][href="${CSS.escape(href)}"]`);
    (next ?? nav.querySelector<HTMLElement>('a[aria-current="page"], a[href]'))?.focus();
  }, [pins]);
  const endDrag = () => {
    setDragPin(null);
    setDropPin(null);
  };
  // The scrollbar shows while the places move (variant 2, Daniel 3. 12.) and fades a moment after.
  const scrollQuiet = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(scrollQuiet.current), []);
  const scrollKey=prefs.loaded?prefs.scope+".scroll."+(groupOpen?"more":"main"):"";
  useLayoutEffect(()=>{
    const nav=navRef.current;
    if(!scrollKey||!nav)return;
    try{nav.scrollTop=Number(sessionStorage.getItem(scrollKey))||0;}catch{ /* Navigation still works. */ }
  },[scrollKey]);
  const onNavScroll = () => {
    fadeEdges();
    const nav = navRef.current;
    if (!nav) return;
    if(scrollKey)try{sessionStorage.setItem(scrollKey,String(nav.scrollTop));}catch{ /* Session storage unavailable. */ }
    nav.dataset.moving = "true";
    clearTimeout(scrollQuiet.current);
    scrollQuiet.current = setTimeout(() => { delete nav.dataset.moving; }, 700);
  };
  // The sliding backing (DIZAJN-PRAVILA, klizna podloga): one backing follows the pointer from place to place.
  const movePad = (event: ReactPointerEvent<HTMLElement>) => {
    const nav = navRef.current;
    if (!nav || event.pointerType === "touch") return;
    const target = (event.target as HTMLElement).closest<HTMLElement>("a, button");
    if (!target || !nav.contains(target) || target.closest("[inert]") !== null) return;
    const top = (target.getBoundingClientRect().top - nav.getBoundingClientRect().top) / scaleRef.current + nav.scrollTop;
    nav.style.setProperty("--pad-y", `${top}px`);
    nav.style.setProperty("--pad-h", `${target.offsetHeight}px`);
    if (nav.dataset.pad === "on") return;
    nav.dataset.pad = "on";
    // The first backing only appears; from then on it slides.
    window.requestAnimationFrame(() => { if (nav.dataset.pad === "on") nav.dataset.padMoving = "true"; });
  };
  const leavePad = () => {
    const nav = navRef.current;
    if (!nav) return;
    delete nav.dataset.pad;
    delete nav.dataset.padMoving;
  };
  // Below the reference the window scale is 1; the narrow rail and the phone meet the zoom only by the text size.
  // A page that keeps the window scale (the editor) also keeps its own text size.
  const shellScale = fixedScale ? 1 : Math.round((rail ? scale : 1) * text * 100) / 100;
  scaleRef.current = shellScale;
  // What lives on the body (the bell's toast, page portals) reads the same scale from the root.
  useEffect(() => {
    const root = document.documentElement;
    if (shellScale === 1) root.style.removeProperty("--page-scale");
    else root.style.setProperty("--page-scale", String(shellScale));
    return () => { root.style.removeProperty("--page-scale"); };
  }, [shellScale]);
  const shellStyle = rail
    ? ({ "--side-w": `${mode === "desktop" ? clampRail(width) : RAIL_MIN}px`, "--rail-w": `${clampRail(width)}px`, "--page-scale": shellScale } as CSSProperties)
    : undefined;
  const wideLabel = wide ? railText.collapse : railText.expand;
  const order = new Map(items.map((item, index) => [item.href, index]));
  // Every rail keeps the fold of "Ostalo"; the narrow rail shows it as an icon (Daniel 3. 12.).
  const showMore = groupOpen;
  const hasMenu = person !== null || profile !== null || links.length > 0 || help !== undefined || account !== undefined;
  const accountIn = (className: string | undefined, art: ReactNode | null) =>
    typeof account === "function" ? account(className, art) : account;
  const marks = [railText.markNarrow, railText.markWide, railText.markWidest];
  const brandContent = (
    <>
      <DucturaMark className={styles.mark} />
      <span className={styles.word} aria-hidden="true">{name}</span>
    </>
  );

  // A pin wears its own letters on its own tone (variant C, Daniel 3. 12.), so five works tell apart at a glance.
  const renderItem = (item: SideShellItem, pin?: number) => {
    if(pin===undefined&&writing&&(wide||mobile)&&item.href.endsWith("/student/nastavi-pisati"))return <div key={item.href} onContextMenu={e=>{if(railOwner&&!e.shiftKey){e.preventDefault();prefs.select(item.href);}}}>{writing}</div>;
    const count = item.count ?? 0;
    const text = badgeText(count);
    return (
      <a key={item.href} href={item.href} onContextMenu={railOwner&&pin===undefined?e=>{if(!e.shiftKey){e.preventDefault();hideFlyout();prefs.select(item.href);}}:undefined} aria-current={current === item.href ? "page" : undefined} data-pin={pin}
        aria-describedby={pin !== undefined && (onPinMove || onPinRemove) ? pinHintId : undefined}
        style={{ "--i": order.get(item.href) ?? 0 } as CSSProperties} {...flyoutEvents(item.label, railIconFor(item.href), text)}>
        <span className={styles.ico}>
          {pin === undefined ? <RailArt name={railIconFor(item.href)} className={styles.art} /> : (
            <span className={styles.pinMark} data-tone={PIN_TONES[pin % PIN_TONES.length]} aria-hidden="true">
              {initialsOf(item.label.replace(/[^\p{L}\p{N}\s]/gu, " "))}
            </span>
          )}
          {text !== "" ? <Badge count={count} tone={item.tone ?? "gold"} className={styles.badge ?? ""} /> : null}
        </span>
        <span className={styles.label}>{item.label}</span>
        {text !== "" ? <span className={styles.sr}>{`, ${text} ${railText.unread}`}</span> : null}
      </a>
    );
  };
  const extraGroup=(title:string,list:readonly SideShellItem[])=>list.length?<div className={styles.pins} role="group" aria-label={title}>
    <span className={styles.pinsTitle} aria-hidden="true">{title}</span>
    {list.map(item=>renderItem(item))}
  </div>:null;
  const primaryRows=<>{mainItems.map((item)=>renderItem(item))}{prefs.groups.map(group=><Fragment key={group.name}>{extraGroup(group.name,group.items)}</Fragment>)}{extraGroup("Favoriti",prefs.stars)}
    {(wide||mobile)&&extraGroup(prefs.prefs.smart==="recent"?"Nedavno otvoreno":"Najčešće",prefs.smart)}</>;
  // The places of one section form a group under its name, the way the pinned places do.
  const renderPlaces = (list: readonly SideShellItem[]) => {
    const rows: ReactNode[] = [];
    for (let at = 0; at < list.length;) {
      const section = list[at]?.section;
      let end = at + 1;
      while (section !== undefined && end < list.length && list[end]?.section === section) end += 1;
      const part = list.slice(at, end);
      rows.push(section === undefined ? part.map((item) => renderItem(item)) : (
        <div key={`section:${section}`} className={styles.pins} role="group" aria-label={section}>
          <span className={styles.pinsTitle} aria-hidden="true">{section}</span>
          {part.map((item) => renderItem(item))}
        </div>
      ));
      at = end;
    }
    return rows;
  };
  const pinHintId = `${navId}-pins`;
  // No group, and no line, while nothing is pinned.
  const pinRows = pins.length > 0 ? (
    <>
      <span className={styles.sep} aria-hidden="true" />
      <div className={styles.pins} role="group" aria-label={railText.pinned}>
        <span className={styles.pinsTitle} aria-hidden="true">{railText.pinned}</span>
        {pins.map((pin, index) => (
          <div key={pin.href} className={styles.pinRow} data-pin-href={pin.href} draggable={onPinMove !== undefined}
            data-dragging={dragPin === index ? "true" : undefined}
            data-drop={dropPin === index && dragPin !== null && dragPin !== index ? (dragPin > index ? "before" : "after") : undefined}
            onDragStart={(event) => {
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", pin.label);
              hideFlyout();
              setDragPin(index);
            }}
            onDragOver={(event) => {
              if (dragPin === null) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              if (dropPin !== index) setDropPin(index);
            }}
            onDrop={(event) => {
              event.preventDefault();
              if (dragPin !== null && dragPin !== index && onPinMove) {
                onPinMove(dragPin, index);
                setPinSay(`${pins[dragPin]?.label ?? ""}, ${railText.pinPlace} ${index + 1} ${railText.pinOf} ${pins.length}`);
              }
              endDrag();
            }}
            onDragEnd={endDrag}>
            {renderItem(pin, index)}
            {onPinRemove ? (
              <button type="button" className={styles.unpin} aria-label={`${railText.unpin}: ${pin.label}`} tabIndex={-1}
                onClick={() => unpinAt(index)}>
                <RailIcon name="close" />
              </button>
            ) : null}
          </div>
        ))}
        {onPinMove || onPinRemove ? <span id={pinHintId} className={styles.sr}>{onPinMove ? railText.pinMoveHint : railText.pinRemoveHint}</span> : null}
      </div>
    </>
  ) : null;
  const toggleMenu = () => {
    hideFlyout();
    setMenuOpen((was) => !was);
  };
  // ArrowDown or ArrowUp on the closed avatar opens the menu on its first or last row.
  const onAvatarKey = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (menuOpen || (event.key !== "ArrowDown" && event.key !== "ArrowUp")) return;
    event.preventDefault();
    menuFocus.current = event.key === "ArrowDown" ? "first" : "last";
    toggleMenu();
  };

  const dockBack = docked && back ? (
    <a className={styles.dockBack} href={back.href} aria-label={back.label}>
      <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" /></svg>
      <span>{back.label.replace(/^[^:]+: /u, "")}</span>
    </a>
  ) : null;

  return (
    <div ref={shellRef} className={styles.shell} data-shell="" data-task-dock={docked || undefined} data-dock-menu={docked && sheet || undefined} data-shell-role={role ?? undefined} data-settings-center={settingsCenter && profile ? (center ? "active" : "ready") : undefined}
      data-ready={ready ? "true" : undefined} data-mode={ready ? mode : undefined}
      data-wide={rail ? String(wide) : undefined} data-dragging={dragging ? "true" : undefined}
      data-float={floating ? "true" : undefined} data-move={rail ? move : undefined} style={shellStyle}>
      {prefs.modal}
      {center&&settingsCenter&&profile&&<Suspense fallback={null}><AccountCenter start={centerStart} beside={centerBeside} accountActions={settingsCenter==="preview"?null:accountIn(undefined,null)} accountRole={role} panel={profilePanel} looks={lookPanel} profile={profile} links={links} name={person?.name??railText.account} role={person?.role??""} preview={settingsCenter==="preview"} close={()=>{showCenter(false);const back=dockProfile.current ?? avatarButton.current;back?.focus();
        // While the window is modal the page cannot take the focus: once more when it is gone.
        requestAnimationFrame(()=>{if(document.activeElement===document.body)back?.focus();});}}/></Suspense>}
      <aside className={styles.side} data-open={open} data-here={title && !docked ? "true" : undefined} aria-label={sideLabel} id={navId} onClick={closeOnLink} onKeyDown={onSideKey}>
        <div className={styles.head}>
          {brand !== undefined ? brand(styles.brand ?? "", brandContent) : (
            <a className={styles.brand} href={homeHref} aria-label={homeLabel}>{brandContent}</a>
          )}
          {rail && context ? <p className={styles.inst}>{contextMark}{context}</p> : null}
        </div>
        {title ? (
          <div className={styles.here}>
            {back ? (
              <a className={styles.back} href={back.href} aria-label={back.label}>
                <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
                  <path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
            ) : null}
            <span className={styles.title} aria-current={docked ? undefined : "page"}>{title}</span>
          </div>
        ) : null}
        {!docked && <button ref={menu} type="button" className={styles.menu} aria-expanded={open} aria-controls={navId}
          onClick={(event) => {
            focusDrawer.current = mobile && !open && event.detail === 0;
            setMenuOpen(false);
            setOpen((was) => !was);
          }}>
          {/* DIZ-TRAKA-TABLET (Daniel 8. 12.): three lines in place of the word, which stays the button's name. */}
          <svg className={styles.menuIcon} viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
            <path d="M3.5 5.5h13M3.5 10h13M3.5 14.5h13" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
          </svg>
          <span className={styles.sr}>{menuLabel}</span>
        </button>}
        {/* Daniel 3. 12.: on the rail the fold button sits above the places and the bell in the foot; a phone keeps the bell in its top row. */}
        {!mobile ? (
          <div className={styles.top}>
            <button type="button" className={styles.fold} aria-label={wideLabel} aria-keyshortcuts="[" {...flyoutEvents(wideLabel, wide ? "collapse" : "expand")} onClick={() => commit(toggledWidth(widthRef.current, lastWideRef.current))}>
              <RailArt name={wide ? "collapse" : "expand"} className={styles.art} />
              <span className={styles.label}>{wideLabel}</span>
            </button>
          </div>
        ) : docked && dock ? (
          <nav className={styles.taskDock} data-role={role} aria-label={dock.label}>
            {dock.places.map(([path, label]) => {
              const item = items.find(row => row.href.endsWith(path));
              if (!item) return null;
              if (path === WRITING_PLACE && isValidElement<{ compact?: boolean }>(writing)) return <Fragment key={path}>{cloneElement(writing, { compact: true })}</Fragment>;
              return <a key={path} href={item.href} aria-current={current === item.href ? "page" : undefined}>
                <RailArt name={path === WRITING_PLACE ? "workspace" : railIconFor(item.href)} />
                <span>{label}</span>
              </a>;
            })}
            {tools}
            <button ref={dockProfile} type="button" aria-expanded={sheet} aria-controls={menuId} onClick={() => { menuFocus.current = "first"; setSheet(true); setOpen(true); setMenuOpen(true); }}>
              <RailArt name="profile" /><span>Profil</span>
            </button>
          </nav>
        ) : tools !== undefined ? <div className={styles.tools}>{tools}</div> : null}
        <div className={styles.panel}>
          {items.length > 0 ? (
            <nav ref={navRef} aria-label={navLabel} className={styles.nav} onPointerOver={movePad} onPointerLeave={leavePad} onKeyDown={onNavKey} onScroll={onNavScroll}>
              <span className={styles.glow} aria-hidden="true" />
              <span className={styles.sr} aria-live="polite" aria-atomic="true">{pinSay}</span>
              <span className={styles.pad} aria-hidden="true" />
              {moreItems.length > 0 ? (
                <>
                  {/* Daniel 3. 12. (O3): "Ostalo" swaps the places; "Natrag" stays where "Ostalo" was, under a thin line. */}
                  <div className={styles.views}>
                    <div className={styles.view} data-view="main" data-shown={showMore ? "false" : "true"} inert={showMore}>{primaryRows}</div>
                    <div id={groupId} className={styles.view} data-view="more" data-shown={showMore ? "true" : "false"} inert={!showMore}>{renderPlaces(moreItems)}</div>
                  </div>
                  {pinRows}
                  <span className={styles.sep} aria-hidden="true" />
                  <button type="button" className={styles.groupTitle} aria-expanded={groupOpen} aria-controls={groupId} aria-label={groupOpen ? railText.back : railText.more}
                    onClick={() => { hideFlyout(); setGroupOpen(!groupOpen);prefs.remember(!groupOpen); }} {...flyoutEvents(groupOpen ? railText.back : railText.more, groupOpen ? "back" : "more")}>
                    <RailArt name={groupOpen ? "back" : "more"} className={styles.art} />
                    <span className={styles.label}>{groupOpen ? railText.back : railText.more}</span>
                    {groupOpen ? null : <RailIcon name="chevron" className={styles.chev} />}
                  </button>
                </>
              ) : <>{primaryRows}{pinRows}</>}
              {railOwner&&<button type="button" className={styles.groupTitle} aria-label="Uredi navigaciju" aria-haspopup="dialog" onClick={()=>{hideFlyout();prefs.select("");}} {...flyoutEvents("Uredi navigaciju","settings")}>
                <RailArt name="settings" className={styles.art}/><span className={styles.label}>Uredi navigaciju</span>
              </button>}
            </nav>
          ) : null}
          <div className={styles.foot}>
            {!mobile && tools !== undefined ? <div className={styles.footTools} {...toolEvents}>{tools}</div> : null}
            {/* The dock keeps the one search and the one bell; these rows close the drawer and press them. */}
            {docked && ([["search", "Pretraga"], ["bell", "Obavijesti"]] as const).map(([art, label]) => (
              <button key={art} type="button" className={styles.groupTitle} onClick={() => {
                setOpen(false);
                requestAnimationFrame(() => requestAnimationFrame(() => shellRef.current?.querySelector<HTMLElement>(`.${styles.taskDock} [data-rail-art="${art}"]`)?.click()));
              }}>
                <RailArt name={art} className={styles.art} /><span className={styles.label}>{label}</span>
              </button>
            ))}
            {/* DIZ-TRAKA-TABLET (Daniel 8. 12.): a phone's drawer has the rail's avatar and menu at its foot too; the flat list is only the first paint. */}
            {ready ? (
              <>
                {hasMenu ? (
                  <div ref={avatarRef} className={styles.avatar}>
                    <button ref={avatarButton} type="button" className={styles.avatarButton} aria-expanded={menuOpen} aria-controls={menuId} onClick={toggleMenu} onKeyDown={onAvatarKey}
                      {...(menuOpen ? {} : flyoutEvents(person?.name ?? railText.account, "person"))}>
                      <Face person={person} />
                      <span className={styles.who}>
                        <span className={styles.whoName}>{person?.name ?? railText.account}</span>
                        {person !== null ? <span className={styles.whoRole}>{person.role}</span> : null}
                        {person?.status ? <span className={styles.sr}>{`, ${person.status.label}`}</span> : null}
                      </span>
                      <svg className={styles.avatarToggle} viewBox="0 0 16 16" width="15" height="15" aria-hidden="true"><path d="M4 6l4-4 4 4M4 10l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinecap="round" strokeLinejoin="round"/></svg>
                    </button>
                    {/* M3 C (Daniel 3. 12.): the person on top, the rows with their icons, "Odjava" at the bottom. */}
                    <div id={menuId} className={styles.izb} data-center={settingsCenter} role="group" aria-label={railText.account} data-open={menuOpen ? "true" : "false"} inert={!menuOpen} onKeyDown={onMenuKey}>
                      {person !== null ? (
                        <div className={styles.izbFace}>
                          <Face person={person} large />
                          <span className={styles.izbName}>{person.name}</span>
                          <span className={styles.izbRole}>
                            {person.role}{person.status&&settingsCenter?<span className={styles.accountStatus}> · {person.status.label}</span>:null}
                            {context ? <><br />{context}</> : null}
                          </span>
                          {settingsCenter&&profile?<a className={styles.accountProfile} href={profile.href} aria-current={current === profile.href ? "page" : undefined}>{profile.label}</a>:null}
                          {settingsCenter?<button type="button" className={styles.accountClose} aria-label="Zatvori izbornik računa" onClick={()=>{setMenuOpen(false);avatarButton.current?.focus();}}>
                            <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16"/></svg>
                          </button>:null}
                          <span className={styles.izbLine} aria-hidden="true" />
                        </div>
                      ) : null}
                      {profile !== null ? (
                        <>{settingsCenter&&<button type="button" className={styles.izbItem} aria-haspopup="dialog" onClick={()=>openCenter()}><RailArt name="settings" className={styles.izbArt} /><span>Sve postavke</span></button>}
                        {sheet&&<button type="button" className={styles.izbItem} onClick={()=>{setSheet(false);setMenuOpen(false);focusDrawer.current=true;requestAnimationFrame(()=>setOpen(true));}}><span>Sve stranice</span></button>}
                        {settingsCenter&&<div className={styles.accountPair}>
                          <button type="button" onClick={()=>openCenter(2)}><RailArt name="bell" className={styles.izbArt}/><span>Obavijesti</span></button>
                          <button type="button" onClick={()=>openCenter(4)}><RailArt name="key" className={styles.izbArt}/><span>Sigurnost</span></button>
                        </div>}
                        {(!settingsCenter||person===null)&&<a className={styles.izbItem} href={profile.href} aria-current={current === profile.href ? "page" : undefined}>
                          <RailArt name={railIconFor(profile.href)} className={styles.izbArt} />
                          <span>{profile.label}</span>
                        </a>}</>
                      ) : null}
                      {settingsCenter&&<button type="button" className={styles.izbItem} onClick={()=>openLook()}><RailArt name="palette" className={styles.izbArt}/><span>Izgled</span></button>}
                      {settingsCenter&&<button type="button" className={styles.izbItem} onClick={()=>openLook("Radni prostori")}><RailArt name="workspace" className={styles.izbArt}/><span>Radni prostori</span></button>}
                      {/* TEMA-1: the replay prototype's "Okvir" choice, Grafit or Svijetli, in place of the old "Tema: tamna" row. */}
                      <ThemeSwitch showLabel text={railText} className={styles.izbTheme} />
                      {spaceSwitch}
                      {settingsCenter&&<button type="button" className={styles.izbItem} aria-expanded={helpOpen} aria-controls={menuId+"-help"} onClick={()=>setHelpOpen(!helpOpen)}>
                        <svg className={styles.izbArt} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M9.3 9a2.8 2.8 0 1 1 4.3 2.4c-1.1.7-1.6 1-1.6 2.2M12 17h.01"/></svg>
                        <span>Pomoć i informacije</span><RailIcon name="chevron" className={styles.accountChevron}/>
                      </button>}
                      <div id={menuId+"-help"} className={settingsCenter?styles.accountHelp:styles.accountPlain} hidden={settingsCenter!==undefined&&!helpOpen}>
                      {links.map((link) => (
                        <a key={link.href} className={styles.izbItem} href={link.href}
                          aria-current={current === link.href ? "page" : undefined}>
                          <RailArt name={railIconFor(link.href)} className={styles.izbArt} />
                          <span>{link.label}</span>
                        </a>
                      ))}
                      {help?.(styles.izbItem ?? "", <RailArt name="flag" className={styles.izbArt} />)}
                      </div>
                      {account !== undefined ? (
                        <div className={styles.izbOut}>{accountIn(styles.izbItem, <RailArt name="signOut" className={styles.izbArt} />)}</div>
                      ) : null}
                    </div>
                  </div>
                ) : null}
              </>
            ) : (
              <>
                {/* Daniel 3. 12.: the drawer names the person like the account menu on the rail. */}
                {person !== null ? (
                  <div className={styles.person}>
                    <Face person={person} />
                    <span className={styles.who}>
                      <span className={styles.whoName}>{person.name}</span>
                      <span className={styles.whoRole}>{person.role}</span>
                      {person.status ? <span className={styles.sr}>{`, ${person.status.label}`}</span> : null}
                    </span>
                  </div>
                ) : null}
                {context ? <p className={styles.context}>{context}</p> : null}
                {profile !== null ? (
                  <>{settingsCenter&&<button type="button" className={styles.quiet} onClick={()=>openCenter()}>Sve postavke</button>}<a className={styles.quiet} href={profile.href} aria-current={current === profile.href ? "page" : undefined}>{profile.label}</a></>
                ) : null}
                {links.map((link) => (
                  <a key={link.href} className={styles.quiet} href={link.href}
                    aria-current={current === link.href ? "page" : undefined}>{link.label}</a>
                ))}
                {spaceSwitch}
                {help?.(styles.quiet ?? "")}
                {/* TEMA-1: the same "Okvir" choice as the account menu, in the drawer's theme row. */}
                <ThemeSwitch showLabel text={railText} title={themeLabel} className={`${styles.footButton} ${styles.footTheme}`} />
                {account !== undefined ? <div className={styles.account}>{accountIn(undefined, null)}</div> : null}
              </>
            )}
          </div>
        </div>
      </aside>
      {open || floating ? (
        <div className={styles.scrim} aria-hidden="true" onClick={() => { if (floating) closeFloating(); setOpen(false); }} />
      ) : null}
      {rail ? (
        <div className={styles.handle} data-snap={isSnapped(width) ? "true" : undefined} data-hint={hint ? "true" : undefined} role="separator" aria-orientation="vertical" aria-label={railText.resize} tabIndex={0}
          aria-controls={navId} aria-valuemin={RAIL_MIN} aria-valuemax={RAIL_MAX} aria-valuenow={Math.round(clampRail(width))}
          aria-valuetext={railValueText(width, railText.collapsed)}
          onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp}
          onKeyDown={onHandleKey} onDoubleClick={() => commit(RAIL_DEFAULT)}
          onPointerEnter={onHandleEnter} onPointerLeave={onHandleLeave}>
          <span className={styles.tip} aria-hidden="true">{railText.hint}</span>
        </div>
      ) : null}
      {rail ? (
        <div className={styles.marks} aria-hidden="true" data-show={dragging ? "true" : undefined}>
          {RAIL_MARKS.map((x, index) => (
            <span key={x} className={styles.markLabel} style={{ left: x }}
              data-hidden={markHidden(index, width) ? "true" : undefined} data-snap={index === 1 && isSnapped(width) ? "true" : undefined}>
              {marks[index]}
            </span>
          ))}
        </div>
      ) : null}
      {ready && mobile && !open ? (
        <div className={styles.edge} aria-hidden="true" onPointerDown={onEdgeDown} onPointerMove={onEdgeMove} onPointerUp={onEdgeUp} onPointerCancel={() => { swipe.current = null; }} />
      ) : null}
      {flyout !== null && !wide && !mobile && !dragging ? (
        <div className={styles.izlet} aria-hidden="true"
          style={{ top: flyout.y, minHeight: flyout.height, "--izlet-c": railTone(flyout.art) } as CSSProperties}>
          <RailArt name={flyout.art} colors={IZLET_ART} className={styles.izletArt} />
          {flyout.label}
          {flyout.num !== "" ? <span className={styles.izletNum}>{flyout.num}</span> : null}
        </div>
      ) : null}
      {ownMain ? (
        <div data-page="true" className={styles.own} inert={open && mobile}>{children}</div>
      ) : frame === "div" ? (
        <div data-page="true" className={narrow ? `${styles.main} ${styles.narrow}` : broad ? `${styles.main} ${styles.broad}` : styles.main} inert={open && mobile}>{dockBack}{children}</div>
      ) : (
        <main id="sadrzaj" tabIndex={-1} data-page="true" className={narrow ? `${styles.main} ${styles.narrow}` : broad ? `${styles.main} ${styles.broad}` : styles.main} inert={open && mobile}>
          {dockBack}{children}
        </main>
      )}
    </div>
  );
}
