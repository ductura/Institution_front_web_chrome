import { useEffect } from "react";
import styles from "./Host.module.css";

/** The id of the page's `<main>` in the shell (AppShell, SideShell) and in the public pages. */
const MAIN_ID = "sadrzaj";
/** How long a page that still loads is waited for before `<main>` itself takes the focus. */
const WAIT_MS = 2000;

/** The visible main heading of the page shown, if the page has rendered one. */
function mainHeading(main: HTMLElement): HTMLElement | null {
  for (const heading of main.querySelectorAll<HTMLElement>("h1")) {
    if (!heading.hidden && heading.closest("[hidden], [inert]") === null) return heading;
  }
  return null;
}

function take(target: HTMLElement): void {
  // A heading or `<main>` is not focusable on its own; -1 lets a script focus it and keeps it out of the Tab order.
  if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
  target.focus({ preventScroll: true });
}

/**
 * WCAG 2.4.3 and 3.2.x: after a screen opens through the router, the focus does not stay on the
 * link that was pressed (or fall to `<body>` when that link is gone). It moves to the page's main
 * heading, or to `<main id="sadrzaj">` when the page has no heading within WAIT_MS. The page may
 * render later than the route changes, so the heading is waited for. If the page (or the person)
 * has put the focus somewhere of its own meanwhile (an `autofocus` field, a dialog), it stays there.
 * Returns the function that cancels the wait.
 */
export function focusAfterNavigation(doc: Document = document, waitMs: number = WAIT_MS): () => void {
  const start = doc.activeElement;
  let done = false;
  let arrived: HTMLElement | null = null;
  const clearArrival = () => {
    arrived?.classList.remove(styles.arrival!);
    arrived?.removeEventListener("blur", clearArrival);
    arrived = null;
  };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const watch = new MutationObserver(() => attempt(false));

  const finish = () => {
    done = true;
    watch.disconnect();
    if (timer !== undefined) clearTimeout(timer);
  };

  function attempt(last: boolean): void {
    if (done) return;
    const main = doc.getElementById(MAIN_ID);
    const now = doc.activeElement;
    // Something other than the pressed link took the focus (the page itself, or the person): not ours to move.
    if (now !== null && now !== doc.body && now !== start) {
      finish();
      return;
    }
    if (main === null) {
      if (last) finish();
      return;
    }
    const heading = mainHeading(main);
    if (heading !== null) {
      take(heading);
      // TeachingDesk already animates its own header. Keep the cue tied to
      // the initial focus handoff, never to clicking the heading again.
      if (doc.activeElement === heading && !heading.closest("[data-teaching]")) {
        arrived = heading;
        arrived.classList.add(styles.arrival!);
        arrived.addEventListener("blur", clearArrival);
      }
      finish();
    } else if (last) {
      take(main);
      finish();
    }
  }

  attempt(false);
  if (!done) {
    watch.observe(doc.body, { childList: true, subtree: true });
    timer = setTimeout(() => attempt(true), waitMs);
  }
  return () => { finish(); clearArrival(); };
}

/**
 * Runs `focusAfterNavigation` each time `screen` (the address of the screen shown) changes. `null`
 * means no screen to move to (loading, redirect, not found, the editor's own frame): nothing happens.
 */
export function useFocusAfterNavigation(screen: string | null): void {
  useEffect(() => {
    if (screen === null) return undefined;
    return focusAfterNavigation();
  }, [screen]);
}
