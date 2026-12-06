"use client";

import { useCallback, useEffect, useState } from "react";

/**
 * Daniel 4. 12. (4, 10): what this browser remembers of the home, localStorage "ductura.home.v1": the chosen
 * view and order, and that the first-visit intro was closed. Only a convenience: a blocked or empty store
 * reads as the defaults, and nothing of it goes to the server.
 */
export const HOME_KEY = "ductura.home.v1";

type Saved = Record<string, string>;

export function read(): Saved {
  try {
    const raw = window.localStorage.getItem(HOME_KEY);
    const value: unknown = raw === null ? null : JSON.parse(raw);
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Saved) : {};
  } catch {
    return {};
  }
}

export function write(name: string, value: string): void {
  try {
    window.localStorage.setItem(HOME_KEY, JSON.stringify({ ...read(), [name]: value }));
  } catch {
    // A full or blocked store keeps the choice for this visit only.
  }
}

/**
 * One remembered choice among `allowed`. The first render (and the server's) is `initial`; the saved one is
 * read after mount, so the markup never differs between the two.
 */
export function useStoredChoice<T extends string>(name: string, initial: T, allowed: readonly T[]): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    const saved = read()[name];
    if (saved !== undefined && (allowed as readonly string[]).includes(saved)) setValue(saved as T);
    // `allowed` is a fixed list per caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  const choose = useCallback((next: T) => { setValue(next); write(name, next); }, [name]);
  return [value, choose];
}

/**
 * Whether a one-time note is still to show: false until mount, then true until `dismiss`. The query
 * parameter `reopen` (Daniel 5. 12.: "Ponovi vodič" in "Ostalo") shows it once more and leaves the address.
 * `asked` is the router's value of that parameter: a link to the page already open changes only it.
 */
export function useOnce(name: string, reopen?: string, asked?: string | null): [boolean, () => void] {
  const [show, setShow] = useState(false);
  useEffect(() => { setShow(read()[name] !== "done"); }, [name]);
  useEffect(() => {
    if (reopen === undefined) return;
    const params = new URLSearchParams(window.location.search);
    if (!params.has(reopen)) return;
    params.delete(reopen);
    const query = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    setShow(true);
  }, [reopen, asked]);
  const dismiss = useCallback(() => { setShow(false); write(name, "done"); }, [name]);
  return [show, dismiss];
}
