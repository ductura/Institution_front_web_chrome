"use client";

// POST-WEB-ZADANI-PRIKAZI-POPISI-LOGIKA: a list control that starts from the person's default view.
// The control follows the default (the server's value may arrive after the first frame) until the person
// changes it on the page; then the page's own choice holds, and it is kept for the way back like any other.
import type { Dispatch, SetStateAction } from "react";

import { useReturnState } from "../../shared/return-state";

/** `null` means "untouched": the control shows the default. */
export function useDefaultedState<T extends string | boolean>(field: string, fallback: T): [T, Dispatch<SetStateAction<T>>] {
  const [own, setOwn] = useReturnState<T | null>(field, null);
  const set: Dispatch<SetStateAction<T>> = (next) =>
    setOwn((previous) => (typeof next === "function" ? (next as (value: T) => T)(previous ?? fallback) : next));
  return [own ?? fallback, set];
}

/** A saved choice the page has no option for (a sort or a calendar view it does not offer) shows the page's first. */
export function offeredOr<T extends string>(effective: string, offered: readonly T[], first: T): T {
  return (offered as readonly string[]).includes(effective) ? (effective as T) : first;
}
