"use client";
import { useEffect, useState } from "react";

const page = () => document.querySelector<HTMLElement>("[data-shell] > main[data-page]");
export function BackToTop() {
  const [shown, show] = useState(false);
  useEffect(() => {
    const update = () => show(Math.max(window.scrollY, page()?.scrollTop ?? 0) > Math.min(160, window.innerHeight * 0.25));
    update();
    window.addEventListener("scroll", update, { passive: true, capture: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
    };
  }, []);
  if (!shown) return null;
  return <button type="button" className="backTop" aria-label="Na vrh stranice" title="Na vrh stranice" onClick={() => {
    const main = page();
    if (main) {
      if (!main.hasAttribute("tabindex")) {
        main.tabIndex = -1;
        main.addEventListener("blur", () => main.removeAttribute("tabindex"), { once: true });
      }
      main.focus({ preventScroll: true });
      main.scrollTop = 0;
    }
    window.scrollTo({ top: 0, behavior: "instant" });
  }}>
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 4h14M6 13l6-6 6 6M12 7v14"/></svg>
  </button>;
}
