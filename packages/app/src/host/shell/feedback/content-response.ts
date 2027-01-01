import { mayMove, run } from "./quiet";

const ACTION = "button,a[href],[role=button],summary";
/** Controls that already show their new state by themselves. */
const SHOWN = "[role=tablist],[data-segments],[data-motion-toggle],[aria-disabled=true],[data-rail-group]";
const CHOICE = "[role=tab],[role=group]>button[aria-pressed],[data-segments]>button";
const CHOSEN = "[aria-selected=true],[aria-pressed=true],[aria-current=page]";
const SURFACE = "dialog,[role=dialog],[role=menu],nav,aside";

/** As long as the person's own pace of the sliding mark, never longer than 650 ms. */
function pace(el: Element): number {
  const own = /^([.\d]+)(ms|s)\b/u.exec(getComputedStyle(el).getPropertyValue("--theme-slide").trim());
  return own ? Math.min(650, Math.round(Number(own[1]) * (own[2] === "s" ? 1000 : 1))) : 320;
}
/** What a choice changes: the region it names, or the list right after its group. */
function contentOf(group: Element, button: Element): Element | null {
  const named = document.getElementById(button.getAttribute("aria-controls") ?? "");
  if (named && !named.contains(group)) return named;
  if (group.matches("[role=tablist]")) return group.parentElement?.querySelector("[role=tabpanel]:not([hidden])") ?? null;
  for (let node: Element | null = group, step = 0; node && step < 3; node = node.parentElement, step += 1) {
    const next = node.nextElementSibling;
    if (next?.matches("section,ul,ol,table,[role=list],[role=region],[role=tabpanel],[data-results]")) return next;
    if (node.matches("main,dialog,[role=dialog],form")) return null;
  }
  return null;
}

/** A press answers at once, and what it opens or swaps fades in, without moving anything. */
export function contentResponse(): () => void {
  function click(event: Event) {
    if (!(event.target instanceof Element)) return;
    const choice = event.target.closest(CHOICE);
    const group = choice?.closest("[role=tablist],[data-segments],[role=group]");
    if (choice && group) {
      const before = group.querySelector(CHOSEN);
      requestAnimationFrame(() => {
        const now = group.isConnected ? group.querySelector(CHOSEN) : null;
        if (!now || now === before || !mayMove(group)) return;
        const content = contentOf(group, now);
        const time = pace(group);
        if (content && !content.contains(group) && time > 0 && mayMove(content)) {
          run(content, "content", [{ opacity: .36 }, { opacity: 1 }], { duration: time, easing: "cubic-bezier(.27,.07,.22,1)" });
        }
      });
      return;
    }
    const action = event.target.closest(ACTION);
    if (!action || action.matches(":disabled") || action.hasAttribute("aria-pressed") || action.hasAttribute("aria-haspopup") || action.closest(SHOWN)) return;
    const opens = action.getAttribute("aria-expanded") === "false" ? action.getAttribute("aria-controls") : null;
    requestAnimationFrame(() => {
      if (!action.isConnected || !mayMove(action)) return;
      const opacity = Number(getComputedStyle(action).opacity) || 1;
      run(action, "press", [{ opacity: opacity * .74 }, { opacity }], { duration: 185, easing: "ease-out" });
      const panel = opens && action.getAttribute("aria-expanded") === "true" ? document.getElementById(opens) : null;
      if (!panel || panel.hidden || panel.contains(action) || panel.matches(SURFACE) || !mayMove(panel)) return;
      run(panel, "content", [{ opacity: .42 }, { opacity: getComputedStyle(panel).opacity }], { duration: 300, easing: "ease-out" });
    });
  }
  document.addEventListener("click", click, true);
  return () => document.removeEventListener("click", click, true);
}
