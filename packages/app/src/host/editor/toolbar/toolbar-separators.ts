/**
 * The prototype's fit() (toolbar2.js:89): hide empty groups and the last separator before the spacer when nothing
 * follows it. The writing tools of the wrap count as one tool; counters are considered individually.
 */
export function hideLoneSeparators(row: HTMLElement, wrap: HTMLElement): void {
  const shown = (el: HTMLElement) => !el.hasAttribute("data-folded") && el.getClientRects().length > 0;
  const orphaned = new Map<HTMLElement, boolean>();
  let seen = false;
  let lastSep: HTMLElement | null = null;
  for (const el of row.querySelectorAll<HTMLElement>(":scope > *, :scope > [data-counters] > *")) {
    if (el.hasAttribute("data-tool-sep")) {
      orphaned.set(el, !seen);
      if (seen) lastSep = el;
      seen = false;
    } else if (el.hasAttribute("data-toolbar-spacer")) {
      if (!seen && lastSep) orphaned.set(lastSep, true);
      break;
    } else if (el === wrap) {
      seen = [...(el.querySelector('[role="toolbar"]')?.children ?? [])].some((g) => g instanceof HTMLElement && shown(g));
    } else if (!el.hasAttribute("data-counters") && shown(el)) {
      seen = true;
    }
  }
  // Read every tool's visibility before changing separator display. Interleaving these reads with writes forces
  // the browser to lay out the document again for each separator while the editor's toolbar is being fitted.
  for (const [separator, orphan] of orphaned) separator.toggleAttribute("data-orphan", orphan);
}
