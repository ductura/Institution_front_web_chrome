"use client";

import { useCallback, useEffect, useState } from "react";

import type { ReportProfileInfo } from "../izvjestaj/model";

/**
 * STE-LEK-1: the choices a student last made in Lekta's tools, only in this browser. Choices from a list, never
 * anything typed (no names, no JMBAG, no text of a work). The key is in PERSONAL_NOTES (src/client/device-forget.ts),
 * so it leaves at sign-out and is never shown to another person.
 */
export const TOOL_CHOICES_KEY = "ductura.lekta-tools.v1";

function read(): Record<string, unknown> {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(TOOL_CHOICES_KEY) ?? "{}");
    return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

function keep(name: string, value: string): void {
  try {
    localStorage.setItem(TOOL_CHOICES_KEY, JSON.stringify({ ...read(), [name]: value }));
  } catch {
    // A storage that refuses keeps nothing; the choice still holds for this visit.
  }
}

/** A choice that comes back next time. A kept value that is no longer offered is ignored. */
export function useRemembered<T extends string>(name: string, initial: T, allowed: readonly T[]): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(initial);
  // After the first paint, so the server's markup and the browser's first one agree.
  useEffect(() => {
    const kept = read()[name];
    if ((allowed as readonly unknown[]).includes(kept)) setValue(kept as T);
    // The list of what is offered is fixed for the life of the tool.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  const choose = useCallback((next: T) => { setValue(next); keep(name, next); }, [name]);
  return [value, choose];
}

/** The faculty study whose rules were used last: `apply` gets it once; the returned function keeps a new one. */
export function useRememberedProfile(profiles: readonly ReportProfileInfo[], apply: (unitId: string, profileId: string) => void): (profileId: string) => void {
  useEffect(() => {
    const kept = profiles.find((profile) => profile.id === read().profile);
    if (kept !== undefined) apply(kept.unitId, kept.id);
    // Once per set of profiles; a later choice of the student is not overwritten.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profiles]);
  return useCallback((profileId: string) => keep("profile", profileId), []);
}
