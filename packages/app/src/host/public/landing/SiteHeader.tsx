import { useEffect, useRef, useState } from "react";

import { ThemeSwitch } from "@ductura/ui";

import { messagesHr } from "../../../../../../src/lib/i18n/messages.hr";

import { DisplayPrefs } from "../DisplayPrefs";

import { EDGE_DOWNLOADS_LINK, EDGE_HOME_LINK, EDGE_LINK } from "./edge";
import { Mark } from "./Mark";
import styles from "./SiteHeader.module.css";

const t = messagesHr.landing.header;

const SECTIONS = [
  ["#kako", t.howItWorks],
  ["#nastavnik", t.forTeachers],
  ["#privatnost", t.privacy],
  ["#ustanove", t.forInstitutions],
] as const;

/** The menu of the narrow header: the example first, then the sections, the questions and the app. */
const MENU_SECTIONS = [
  ["#prikaz", t.tryEditor],
  ...SECTIONS,
  ["#pitanja", t.questions],
] as const;

/** The page's sections in the order they stand on the page; the last one that has reached the top is the active one. */
const TRACKED = ["prikaz", "kako", "nastavnik", "privatnost", "ustanove", "pitanja", "preuzmi"] as const;

const MENU_ID = "izbornik-naslovnice";

/** Which tracked section has reached the reading line under the header ("" while the opening is on screen). */
function activeSection(): string {
  const line = Math.min(230, window.innerHeight * 0.32);
  let current = "";
  for (const id of TRACKED) {
    const el = document.getElementById(id);
    if (el && el.getBoundingClientRect().top <= line) current = id;
  }
  return current;
}

/**
 * The public header, fixed at the top: mark and name on the left, the sections and sign-in on the right.
 * It marks the section being read (`aria-current="location"`). Below 1031 px the sections move into a menu
 * (with the example and the questions as direct links); sign-in stays in the bar at every width, and below
 * 531 px the theme switch moves into the menu. Escape closes the menu and returns focus to its button.
 */
export function SiteHeader() {
  const [open, setOpen] = useState(false);
  const [stuck, setStuck] = useState(false);
  const [active, setActive] = useState("");
  const headerRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  // The reading position: a hairline under the bar once the page has moved, and the section being read.
  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      setStuck(window.scrollY > 18);
      setActive(activeSection());
    };
    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  // While the menu is open: Escape closes it and gives focus back to its button; a press or focus outside closes it.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    };
    const outside = (e: Event) => {
      if (e.target instanceof Node && !headerRef.current?.contains(e.target)) setOpen(false);
    };
    // Widening the window past the menu's breakpoint leaves nothing to close.
    const wide = typeof window.matchMedia === "function" ? window.matchMedia("(min-width: 1031px)") : undefined;
    const onWide = () => setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    wide?.addEventListener?.("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      wide?.removeEventListener?.("change", onWide);
    };
  }, [open]);

  const current = (href: string) => (href === `#${active}` ? ("location" as const) : undefined);

  return (
    <header
      ref={headerRef}
      className={`${styles.header} ${stuck ? styles.stuck : ""}`}
      data-stuck={stuck ? "" : undefined}
    >
      <DisplayPrefs />
      <a className={styles.home} {...EDGE_HOME_LINK} aria-label={t.home}>
        <Mark width={32} height={32} />
        {messagesHr.app.name}
      </a>
      <nav className={styles.nav} aria-label={t.nav}>
        {SECTIONS.map(([href, label]) => (
          <a key={href} className={styles.section} href={href} aria-current={current(href)}>
            {label}
          </a>
        ))}
        <a className={styles.section} {...EDGE_DOWNLOADS_LINK}>
          {t.app}
        </a>
        {/* TEMA-1: the frame's look on every page, here only the moon and the sun beside the sign-in. */}
        <span className={styles.theme}>
          <ThemeSwitch compact />
        </span>
        <a className={styles.signIn} {...EDGE_LINK}>
          {t.signIn}
        </a>
        <button
          ref={triggerRef}
          type="button"
          className={styles.trigger}
          aria-expanded={open}
          aria-controls={MENU_ID}
          aria-label={open ? t.menuClose : t.menuOpen}
          onClick={() => setOpen((v) => !v)}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
            <path d={open ? "M5 5L19 19M19 5L5 19" : "M3 6H21M3 12H21M3 18H21"} />
          </svg>
        </button>
      </nav>
      <nav id={MENU_ID} className={styles.pocket} aria-label={t.quickNav} hidden={!open}>
        {MENU_SECTIONS.map(([href, label]) => (
          <a key={href} href={href} aria-current={current(href)} onClick={() => setOpen(false)}>
            {label}
          </a>
        ))}
        <a {...EDGE_DOWNLOADS_LINK} onClick={() => setOpen(false)}>
          {t.app}
        </a>
        <div className={styles.pocketTheme}>
          <span>{t.appearance}</span>
          <ThemeSwitch compact />
        </div>
      </nav>
    </header>
  );
}
