import { useEffect, useRef, useState, type RefObject } from "react";

/** The focus is lost when it fell to the page itself, or stayed on a control that can no longer be used. */
function focusLost(): boolean {
  const at = document.activeElement;
  return at === null || at === document.body || at.matches(":disabled");
}

/**
 * WCAG 2.4.3: a write often disables or removes the button that started it, and a closing dialog then has
 * nowhere to return the focus. After `answered()` the focus moves to `ref` (the answer, or the changed row),
 * but only when it is lost; a focus the person has moved stays where it is. `shown` is what the view draws from
 * (the value read again after the write): the button may disappear only when that arrives.
 */
export function useFocusAfterWrite<T extends HTMLElement>(shown: unknown): { readonly ref: RefObject<T | null>; readonly answered: () => void } {
  const ref = useRef<T>(null);
  const [answers, setAnswers] = useState(0);
  useEffect(() => {
    if (answers > 0 && focusLost()) ref.current?.focus();
  }, [answers, shown]);
  return { ref, answered: () => setAnswers((n) => n + 1) };
}
