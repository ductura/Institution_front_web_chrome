"use client";

// WEB-PRILOZI-ISTR: true once the element has been on screen. The "Prilozi" card lives in the Mentor tab, which is
// mounted while another tab is shown; it reads its list only when it is first seen, so opening the editor sends no
// request for a card nobody looks at (and does not shift the editor's own first reads). Without IntersectionObserver
// (old browsers, jsdom) the card counts as shown at once.
import { useEffect, useRef, useState, type RefObject } from "react";

export function useShown<T extends Element>(): readonly [RefObject<T | null>, boolean] {
  const ref = useRef<T | null>(null);
  const [shown, setShown] = useState(() => typeof IntersectionObserver === "undefined");
  useEffect(() => {
    if (shown) return undefined;
    const el = ref.current;
    if (el === null) return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) { setShown(true); observer.disconnect(); }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [shown]);
  return [ref, shown] as const;
}
