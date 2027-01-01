"use client";
import {launchGuide} from "./AppearanceGuide";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import "./quick-look.css";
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
  const source = useRef<HTMLButtonElement | null>(null);
  const dismiss = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const id = useId();
  const locked = useLockedTheme();
  function close() {
    toggle(false);
    const button = source.current;
    (button?.isConnected ? button : opener.current)?.focus({ preventScroll: true });
  }
  useEffect(() => {
    const launch = (event: Event) => {
      if (event.defaultPrevented || !(event.target instanceof HTMLButtonElement) || !event.target.hasAttribute("data-quick-launch")) return;
      event.preventDefault();
      source.current = event.target;
      toggle(wasOpen => !wasOpen);
    };
    document.addEventListener("ductura:quick-appearance", launch);
    return () => document.removeEventListener("ductura:quick-appearance", launch);
  }, []);
  useEffect(() => {
    if (!open) return;
    const button = source.current;
    button?.setAttribute("aria-expanded", "true");
    button?.setAttribute("aria-controls", id);
    if (button) dismiss.current?.focus({ preventScroll: true });
    const outside = (e: Event) => {
      if (e.target instanceof Element && e.target.closest("[data-quick-launch]")) return;
      // The account menu stands on the other side: both stay open where both fit.
      if ((window.innerWidth >= 760 || window.innerHeight >= 490) && e.target instanceof Element && e.target.closest("[data-center]")) return;
      if (e.target instanceof Node && !box.current?.contains(e.target)) toggle(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented && !e.isComposing && !document.querySelector("dialog[open]")) {
        e.preventDefault();
        close();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      button?.setAttribute("aria-expanded", "false");
      button?.removeAttribute("aria-controls");
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open, id]);
  return <div ref={box} className="quickAppearance" role="region" aria-label="Brze postavke izgleda">
    {!open && <BackToTop />}
    <button ref={opener} type="button" className="lookToggle" aria-label="Izgled" title="Izgled" aria-expanded={open} aria-controls={id} onClick={() => { source.current = null; toggle(!open); }}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/>
      </svg>
    </button>
    {open && <div id={id} className="lookPopover">
      <div className="lookTop">
        <div className="quickTitle"><strong>Izgled</strong>{saved}</div>
        {locked === null ? <ThemeSwitch compact /> : <span>Tema ustanove</span>}
        <button ref={dismiss} type="button" className="quickDismiss" aria-label="Zatvori izgled" onClick={close}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
        </button>
      </div>
      <button type="button" className="quickGuide" aria-label="Vodič kroz izgled" onClick={()=>{toggle(false);launchGuide();}}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 6Q8 3 2 5v14q6-2 10 1 4-3 10-1V5q-6-2-10 1v14"/>
        </svg>
        <span>Vodič kroz izgled<small>Upoznaj postavke korak po korak</small></span>
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
      </button>
      <small className="lockedHint">Izgled je zaključan. Otključaj ga u svim postavkama.</small>
      <div className="lookTabs" role="group" aria-label="Dio izgleda">
        <button type="button" aria-pressed={!text} onClick={() => showText(false)}><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><rect x="3" y="4" width="18" height="16" rx="4"/><path d="m3 16 6-6 5 5 3-3 4 4"/><circle cx="16" cy="8" r="1"/></svg>Pozadina</button>
        <button type="button" aria-pressed={text} onClick={() => showText(true)}><span aria-hidden="true">Aa</span>Tipografija</button>
      </div>
      <div className="quickBody" key={String(text)}>{text ? type : background}</div>
      <button className="openPalette" type="button" onClick={() => {
        // With the account menu open the look opens next to "Sve postavke", as in the prototype.
        if (window.innerWidth >= 760 && document.querySelector('[data-center][data-open="true"]')
          && !window.dispatchEvent(new Event("ductura:settings-center", { cancelable: true }))) { toggle(false); return; }
        window.dispatchEvent(new Event("ductura:appearance"));
        requestAnimationFrame(() => {
          const panel = document.querySelector<HTMLElement>(".appearancePanel");
          const themes = panel?.querySelector<HTMLElement>(".themes");
          if (panel && themes && window.innerWidth <= 1100) {
            (panel.querySelector<HTMLElement>(":scope > .inner")??panel).scrollTop = themes.offsetTop - (panel.querySelector("header")?.offsetHeight ?? 0);
          }
        });
      }}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round"><path d="M3 7h3m4 0h11M3 17h11m4 0h3"/><circle cx="8" cy="7" r="2"/><circle cx="16" cy="17" r="2"/></svg>
        Sve postavke izgleda
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="m9 5 7 7-7 7"/></svg>
      </button>
    </div>}
  </div>;
}
