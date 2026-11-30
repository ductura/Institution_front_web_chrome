"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

import { toggleTheme } from "../../theme/theme";
import { sideShellHr } from "./messages.hr";
import {
  DRAWER_WIDTH, RAIL_DEFAULT, RAIL_MAX, RAIL_MIN, clampRail, dragWidth, drawerShouldOpen, isWide, keyWidth, modeForWidth,
  nextLastWide, railValueText, readMemory, settleWidth, startWidth, toggledWidth, writeMemory, type RailMode,
} from "./rail";
import { DucturaMark, RailIcon, railIconFor } from "./rail-icons";
import styles from "./SideShell.module.css";

export type SideShellItem = { href: string; label: string };

export type SideShellProps = {
  /** "student", "teacher" or "admin"; the teacher's page frame and error mark differ (prototype.css). */
  role?: string | null;
  /** The app's name beside the mark in the wide rail and on a phone ("Ductura"). */
  name: string;
  /** Where the mark leads and its name for assistive technology ("Ductura, studentska početna"). */
  homeHref: string;
  homeLabel: string;
  /** Name of the side bar (aside) and of the navigation inside it. */
  sideLabel: string;
  navLabel: string;
  items: readonly SideShellItem[];
  /** The href of the item this page belongs to, if any. */
  current?: string;
  /** The visible word of the button that opens the navigation below 768 px ("Izbornik"). */
  menuLabel: string;
  /** Name of the theme button (◐), e.g. "Promijeni svijetlu ili tamnu temu". */
  themeLabel: string;
  /** The words of the rail's handle and its fold button; Croatian when absent. */
  railText?: { resize: string; collapse: string; expand: string; collapsed: string };
  /** A quiet line at the top of the foot: the institution's name from the session (#2028 c.6993786629 §3.3). */
  context?: string | null;
  /** Quiet links of the foot ("Kako Ductura radi", "Izjava o pristupačnosti"). */
  links?: readonly SideShellItem[];
  /** A help control in the foot; gets the class of the foot's quiet links. */
  help?: (linkClass: string) => ReactNode;
  /** Controls that keep their own look, above the foot (e.g. the notification bell). */
  tools?: ReactNode;
  /** The account place at the end of the foot: "Odjava" (and the profile link), as outlined buttons. */
  account?: ReactNode;
  /**
   * VIZ-MOB-TRAKA-1 (Figma 451:975): the page's name, shown at 640 px and below in place of the app's
   * name, in one row of 56 px with the back link, the tools and "⋯" (the menu).
   */
  title?: string | null;
  /** Where the back link of that row leads and its name ("Natrag: Moji kolegiji"); none on the role's home. */
  back?: SideShellItem | null;
  /** The prototype's .main.narrow (640 px; 680 px for the teacher). */
  narrow?: boolean;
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

/** Flips the theme on `<html>` itself, so React never holds a copy that could disagree. */
function flipTheme() {
  let storage: Storage | undefined;
  try {
    storage = window.localStorage;
  } catch {
    // Storage blocked: the theme still flips for this page.
  }
  toggleTheme(document.documentElement, storage);
}

function localStore(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

type Flyout = { label: string; top: number; height: number };

/**
 * The left glass rail (VIZ-TRAKA-STAKLO, approved prototype koncepti/staklo-2/traka.html). From 1100 px
 * it is a rail of 64 / 232 / 300 px that the person drags by its handle (and keeps), from 768 px a narrow
 * rail that opens over the page, below 768 px a drawer behind "Izbornik" with an edge swipe. The page
 * stays in `<main id="sadrzaj">`. Server and first render are the same at every width: the width comes
 * from CSS until the page has mounted, then from the state below.
 */
export function SideShell({
  role = null, name, homeHref, homeLabel, sideLabel, navLabel, items, current, menuLabel, themeLabel, railText = sideShellHr.rail,
  context = null, links = [], help, tools, account, title = null, back = null, narrow = false, ownMain = false, navId = "bocna-navigacija", frame = "main", children,
}: SideShellProps) {
  const [open, setOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<RailMode>("desktop");
  const [width, setWidth] = useState(RAIL_DEFAULT);
  const [lastWide, setLastWide] = useState(RAIL_DEFAULT);
  const [dragging, setDragging] = useState(false);
  const [flyout, setFlyout] = useState<Flyout | null>(null);
  const menu = useRef<HTMLButtonElement>(null);
  const modeRef = useRef<RailMode>("desktop");
  const widthRef = useRef(RAIL_DEFAULT);
  const lastWideRef = useRef(RAIL_DEFAULT);
  const drag = useRef<{ x: number; start: number } | null>(null);
  const swipe = useRef<{ x: number; y: number; t: number; lastX: number; lastT: number; velocity: number; active: boolean } | null>(null);
  const flyoutTimer = useRef<number | undefined>(undefined);
  const flyoutShown = useRef(false);

  const wide = isWide(width);
  const mobile = mode === "mobile";
  // On a tablet the wide rail floats over the page; the column of the page stays 64 px.
  const floating = mode === "tablet" && wide;

  const apply = useCallback((next: number) => {
    widthRef.current = next;
    setWidth(next);
  }, []);

  // The window decides the mode; the desktop starts from the memory, a tablet and a phone narrow.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 1100px)");
    const tablet = window.matchMedia("(min-width: 768px)");
    const read = () => {
      const next = modeForWidth(desktop.matches ? 1100 : tablet.matches ? 768 : 0);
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
    return () => {
      desktop.removeEventListener("change", read);
      tablet.removeEventListener("change", read);
    };
    // `ready` only decides the first run; the listeners must not be re-bound by it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apply]);

  const hideFlyout = useCallback(() => {
    window.clearTimeout(flyoutTimer.current);
    flyoutShown.current = false;
    setFlyout(null);
  }, []);

  const closeFloating = useCallback(() => {
    apply(RAIL_MIN);
  }, [apply]);

  // Esc, in the prototype's order: the flyout, the wide rail floating on a tablet, the drawer.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector("dialog[open]")) return;
      if (flyoutShown.current) {
        hideFlyout();
      } else if (floating) {
        closeFloating();
      } else if (open) {
        setOpen(false);
        menu.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, floating, hideFlyout, closeFloating]);

  useEffect(() => () => window.clearTimeout(flyoutTimer.current), []);

  /** A width the person chose: kept in the state, and on the desktop in the memory. */
  const commit = (next: number) => {
    const last = nextLastWide(next, lastWideRef.current);
    lastWideRef.current = last;
    setLastWide(last);
    apply(next);
    writeMemory(localStore(), modeRef.current, { width: last, wide: isWide(next) });
  };

  // Following a link of the side bar closes it (the page changes in place); a floating rail folds again.
  const closeOnLink = (event: { target: EventTarget }) => {
    if (event.target instanceof Element && event.target.closest("a[href]") !== null) {
      setOpen(false);
      if (floating) closeFloating();
    }
  };

  const onHandleDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, start: widthRef.current };
    hideFlyout();
    setDragging(true);
  };
  const onHandleMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (drag.current === null) return;
    apply(dragWidth(drag.current.start, event.clientX - drag.current.x));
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
  const showFlyout = (label: string, element: HTMLElement, immediate = false) => {
    if (wide || mobile || dragging) return;
    window.clearTimeout(flyoutTimer.current);
    const show = () => {
      const box = element.getBoundingClientRect();
      flyoutShown.current = true;
      setFlyout({ label, top: box.top, height: box.height });
    };
    if (immediate) show();
    else flyoutTimer.current = window.setTimeout(show, flyoutShown.current ? 60 : 150);
  };
  const leaveFlyout = () => {
    window.clearTimeout(flyoutTimer.current);
    flyoutTimer.current = window.setTimeout(hideFlyout, 200);
  };
  const flyoutEvents = (label: string) => ({
    onPointerEnter: (event: ReactPointerEvent<HTMLElement>) => {
      if (event.pointerType !== "touch") showFlyout(label, event.currentTarget);
    },
    onPointerLeave: leaveFlyout,
    onFocus: (event: { currentTarget: HTMLElement }) => {
      let visible = false;
      try {
        visible = event.currentTarget.matches(":focus-visible");
      } catch {
        // An engine without :focus-visible shows no flyout on focus.
      }
      if (visible) showFlyout(label, event.currentTarget, true);
    },
    onBlur: hideFlyout,
  });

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
  const shellStyle = rail
    ? ({ "--side-w": `${mode === "desktop" ? clampRail(width) : RAIL_MIN}px`, "--rail-w": `${clampRail(width)}px` } as CSSProperties)
    : undefined;
  const wideLabel = wide ? railText.collapse : railText.expand;

  return (
    <div className={styles.shell} data-shell-role={role ?? undefined}
      data-ready={ready ? "true" : undefined} data-mode={ready ? mode : undefined}
      data-wide={rail ? String(wide) : undefined} data-dragging={dragging ? "true" : undefined}
      data-float={floating ? "true" : undefined} style={shellStyle}>
      <aside className={styles.side} data-open={open} data-here={title ? "true" : undefined} aria-label={sideLabel} id={navId} onClick={closeOnLink}>
        <a className={styles.brand} href={homeHref} aria-label={homeLabel}>
          <DucturaMark className={styles.mark} />
          <span className={styles.word} aria-hidden="true">{name}</span>
        </a>
        {title ? (
          <div className={styles.here}>
            {back ? (
              <a className={styles.back} href={back.href} aria-label={back.label}>
                <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" focusable="false">
                  <path d="M12.5 4.5 7 10l5.5 5.5" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </a>
            ) : null}
            <span className={styles.title} aria-current="page">{title}</span>
          </div>
        ) : null}
        <button ref={menu} type="button" className={styles.menu} aria-expanded={open} aria-controls={navId}
          onClick={() => setOpen((was) => !was)}>
          {menuLabel}
        </button>
        {tools !== undefined ? <div className={styles.tools}>{tools}</div> : null}
        <div className={styles.panel}>
          {items.length > 0 ? (
            <nav aria-label={navLabel} className={styles.nav}>
              {items.map((item) => (
                <a key={item.href} href={item.href} aria-current={current === item.href ? "page" : undefined} {...flyoutEvents(item.label)}>
                  <RailIcon name={railIconFor(item.href)} className={styles.icon} />
                  <span className={styles.label}>{item.label}</span>
                </a>
              ))}
            </nav>
          ) : null}
          <div className={styles.foot}>
            {context ? <p className={styles.context}>{context}</p> : null}
            {links.map((link) => (
              <a key={link.href} className={styles.quiet} href={link.href}
                aria-current={current === link.href ? "page" : undefined}>{link.label}</a>
            ))}
            {help?.(styles.quiet ?? "")}
            {rail ? (
              <button type="button" className={styles.fold} aria-label={wideLabel} onClick={() => commit(toggledWidth(widthRef.current, lastWideRef.current))}>
                <RailIcon name={wide ? "collapse" : "expand"} className={styles.icon} />
                <span className={styles.label}>{wideLabel}</span>
              </button>
            ) : null}
            <button type="button" className={styles.footButton} aria-label={themeLabel} onClick={flipTheme}>◐</button>
            {account !== undefined ? <div className={styles.account}>{account}</div> : null}
          </div>
        </div>
      </aside>
      {open || floating ? (
        <div className={styles.scrim} aria-hidden="true" onClick={() => { if (floating) closeFloating(); setOpen(false); }} />
      ) : null}
      {rail ? (
        <div className={styles.handle} role="separator" aria-orientation="vertical" aria-label={railText.resize} tabIndex={0}
          aria-controls={navId} aria-valuemin={RAIL_MIN} aria-valuemax={RAIL_MAX} aria-valuenow={Math.round(clampRail(width))}
          aria-valuetext={railValueText(width, railText.collapsed)}
          onPointerDown={onHandleDown} onPointerMove={onHandleMove} onPointerUp={onHandleUp} onPointerCancel={onHandleUp}
          onKeyDown={onHandleKey} onDoubleClick={() => commit(RAIL_DEFAULT)} />
      ) : null}
      {ready && mobile && !open ? (
        <div className={styles.edge} aria-hidden="true" onPointerDown={onEdgeDown} onPointerMove={onEdgeMove} onPointerUp={onEdgeUp} onPointerCancel={() => { swipe.current = null; }} />
      ) : null}
      {flyout !== null && !wide && !mobile && !dragging ? (
        <div className={styles.izlet} aria-hidden="true" style={{ top: flyout.top, minHeight: flyout.height }}>{flyout.label}</div>
      ) : null}
      {ownMain ? (
        <div className={styles.own} inert={open && mobile}>{children}</div>
      ) : frame === "div" ? (
        <div className={narrow ? `${styles.main} ${styles.narrow}` : styles.main} inert={open && mobile}>{children}</div>
      ) : (
        <main id="sadrzaj" tabIndex={-1} className={narrow ? `${styles.main} ${styles.narrow}` : styles.main} inert={open && mobile}>
          {children}
        </main>
      )}
    </div>
  );
}
