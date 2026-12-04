// ED-CIJELI B42 (prototype features.js `help`, "Promijeni pomoć u tekstu"): asks the page to open the help dialog
// "Što Ductura podcrtava dok pišete" (the "writing" view of EditorHelpDialogs). The host that owns the dialog listens.
import { useEffect, useRef } from "react";

import type { EditorHelpView } from "./EditorHelp";

const EVENT = "ductura:editor-help";

/** Asks the page to open a help view; false when no host took it. */
export function requestHelpView(view: EditorHelpView = "writing", target: EventTarget = document): boolean {
  return !target.dispatchEvent(new CustomEvent<EditorHelpView>(EVENT, { detail: view, cancelable: true }));
}

/** The host's side: a request calls `open` with the view. */
export function useHelpViewRequest(open: (view: EditorHelpView) => void): void {
  const latest = useRef(open);
  latest.current = open;
  useEffect(() => {
    const asked = (event: Event) => {
      event.preventDefault();
      latest.current((event as CustomEvent<EditorHelpView>).detail);
    };
    document.addEventListener(EVENT, asked);
    return () => document.removeEventListener(EVENT, asked);
  }, []);
}
