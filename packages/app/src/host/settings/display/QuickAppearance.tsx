"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { BackToTop } from "./BackToTop";
import { ThemeSwitch } from "@ductura/ui";
import { useLockedTheme } from "./theme-lock";

type Props = {
  background: ReactNode;
  type: ReactNode;
  saved: ReactNode;
};

export function QuickAppearance({ background, type, saved }: Props) {
  const [open, toggle] = useState(false);
  const [text, showText] = useState(false);
  const opener = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const locked = useLockedTheme();
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (e.target instanceof Node && !box.current?.contains(e.target)) toggle(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !e.isComposing) {
        e.preventDefault();
        toggle(false);
        opener.current?.focus({ preventScroll: true });
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return <div ref={box} className="quickAppearance" role="region" aria-label="Brze postavke izgleda">
    {!open && <BackToTop />}
    <button ref={opener} type="button" className="lookToggle" aria-label="Izgled" title="Izgled" aria-expanded={open} aria-controls={id} onClick={() => toggle(!open)}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>
      </svg>
    </button>
    {open && <div id={id} className="lookPopover">
      <div className="lookTop">
        {locked === null ? <ThemeSwitch compact /> : <span>Tema ustanove</span>}
        {saved}
      </div>
      <div className="lookTabs" role="group" aria-label="Dio izgleda">
        <button type="button" aria-pressed={!text} onClick={() => showText(false)}>Pozadina</button>
        <button type="button" aria-pressed={text} onClick={() => showText(true)}>Tipografija</button>
      </div>
      {text ? type : background}
      <button className="openPalette" type="button" onClick={() => {
        window.dispatchEvent(new Event("ductura:appearance"));
        requestAnimationFrame(() => {
          const panel = document.querySelector<HTMLElement>(".appearancePanel");
          const themes = panel?.querySelector<HTMLElement>(".themes");
          if (panel && themes && window.innerWidth <= 1100) {
            panel.scrollTop = themes.offsetTop - (panel.querySelector("header")?.offsetHeight ?? 0);
          }
        });
      }}>
        <span aria-hidden="true" />Boje, animacije i izgled
      </button>
    </div>}
  </div>;
}
