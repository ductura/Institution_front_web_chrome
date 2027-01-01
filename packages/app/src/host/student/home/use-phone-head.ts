import { useEffect } from "react";

const NARROW = 900;

/**
 * On a phone the sticky head of the tasks steps aside while the list is read downwards and comes back as soon as
 * the finger turns. `data-head-small` and `--task-head` stand on the page, so what sticks below the head follows it.
 */
export function usePhoneHead() {
  useEffect(() => {
    let last = window.scrollY;
    const desk = () => document.querySelector<HTMLElement>('[data-task-desk="true"]');
    const measure = (page: HTMLElement) => {
      const head = page.querySelector<HTMLElement>(":scope > header");
      const small = page.hasAttribute("data-head-small");
      const height = window.innerWidth >= NARROW || !head ? "0px" : small ? "calc(48px / var(--shell-zoom, 1))" : `${head.offsetHeight}px`;
      if (page.style.getPropertyValue("--task-head") !== height) page.style.setProperty("--task-head", height);
    };
    const scroll = () => {
      const page = desk();
      if (!page) return;
      const y = window.scrollY;
      if (window.innerWidth >= NARROW || y < 16 || y < last - 6) page.removeAttribute("data-head-small");
      else if (y > 90 && y > last + 6 && !document.querySelector("dialog[open]")) page.setAttribute("data-head-small", "");
      if (Math.abs(y - last) > 6 || y < 16) last = y;
      measure(page);
    };
    scroll();
    window.addEventListener("scroll", scroll, { passive: true });
    window.addEventListener("resize", scroll);
    return () => {
      window.removeEventListener("scroll", scroll);
      window.removeEventListener("resize", scroll);
    };
  }, []);
}
