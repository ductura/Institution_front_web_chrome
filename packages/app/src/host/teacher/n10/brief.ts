"use client";

// 3-R11 "Samo bitno": on a phone the page opens with the short view and the rest waits behind one button. The hiding is
// the sheet's (SummaryPage.module.css), so a wider screen and print always have the whole page.
import { useEffect, useState, type MouseEvent } from "react";
import { flushSync } from "react-dom";

const key = (documentId: string) => `ductura:sazetak-cijeli:${documentId}`;

/** Kept for this tab only, so that going back from the replay finds the page as it was left. */
function keep(documentId: string, whole: boolean) {
  try {
    if (whole) window.sessionStorage.setItem(key(documentId), "1");
    else window.sessionStorage.removeItem(key(documentId));
  } catch { /* Without storage the page only opens short again. */ }
}

function kept(documentId: string) {
  try { return window.sessionStorage.getItem(key(documentId)) !== null; } catch { return false; }
}

export function useBrief(documentId: string) {
  const [whole, setState] = useState(false);
  const setWhole = (next: boolean) => { keep(documentId, next); setState(next); };
  // A return from the replay names a session, and a part of the page can be asked for by its address.
  useEffect(() => {
    setState(kept(documentId) || window.location.hash !== "" || new URLSearchParams(window.location.search).has("sesija"));
  }, [documentId]);
  return {
    brief: !whole,
    toggle: () => setWhole(!whole),
    /** A link to a part further down shows the page before the browser or `onJump` goes there. */
    onLink: (event: MouseEvent) => {
      if ((event.target as Element).closest('a[href^="#"]') !== null) flushSync(() => setWhole(true));
    },
  };
}
