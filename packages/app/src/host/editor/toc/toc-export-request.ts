// ED-OGL-24: the sample's `toc` command ("Sadržaj") asks for its dialog "Sadržaj pri izvozu". The toolbar, which knows
// the work's table-of-contents switch, asks; the dialog's host answers. Same small shape as the other dialog requests.
import { useEffect, useRef } from "react";

const EVENT = "ductura:toc-export";

/** Asks for the dialog; false when no host took it. */
export function requestTocExport(target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent(EVENT, { cancelable: true }));
}

/** The host's side: while `enabled`, a request calls `open`. */
export function useTocExportRequest(open: () => void, enabled = true): void {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    if (!enabled) return undefined;
    const asked = (event: Event) => { event.preventDefault(); latest.current(); };
    document.addEventListener(EVENT, asked);
    return () => { document.removeEventListener(EVENT, asked); };
  }, [enabled]);
}
