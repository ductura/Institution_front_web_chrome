// ED-OGL-3a: the four dialogs of the sample's palette that the work page itself answers (Stil i poravnanje, Redoslijed
// poglavlja, Podaci o radu, Što vidi mentor?). Asked through one event, as dialog-request.ts does for the older ones;
// kept in its own file so the shared list of dialog names stays untouched.
import { useEffect, useRef, useSyncExternalStore } from "react";

export const SAMPLE_A_DIALOGS = ["style", "order", "facts", "visibility"] as const;
export type SampleADialog = (typeof SAMPLE_A_DIALOGS)[number];

const EVENT = "ductura:sample-a-dialog";

/** Asks the page to open one dialog; false when no host took it. */
export function requestSampleA(name: SampleADialog, target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent<SampleADialog>(EVENT, { detail: name, cancelable: true }));
}

let hosts = 0;
const watchers = new Set<() => void>();
const watch = (watcher: () => void) => { watchers.add(watcher); return () => { watchers.delete(watcher); }; };
const announce = () => watchers.forEach((watcher) => watcher());

/** True while a host that can open these dialogs is mounted; an entry without one is listed disabled. */
export const sampleAOffered = (): boolean => hosts > 0;
export const useSampleAOffered = (): boolean => useSyncExternalStore(watch, sampleAOffered, () => false);

/** The host's side: while mounted, a request for any of the dialogs calls `open` with its name. */
export function useSampleARequest(open: (name: SampleADialog) => void): void {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    const asked = (event: Event) => {
      event.preventDefault();
      latest.current((event as CustomEvent<SampleADialog>).detail);
    };
    document.addEventListener(EVENT, asked);
    hosts += 1;
    announce();
    return () => {
      document.removeEventListener(EVENT, asked);
      hosts -= 1;
      announce();
    };
  }, []);
}
