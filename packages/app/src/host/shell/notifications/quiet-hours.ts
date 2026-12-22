"use client";

import { useEffect, useState } from "react";

import type { PersonalValue } from "@/client/personal-settings";
import { DEFAULT_REGION, oneOf, REGION_KEYS, TIME_ZONES } from "../../settings/region/region";
import { personalStore, type PersonalState, type PersonalStore } from "../../settings/personal/store";

// POST-WEB-TIHI-SATI-LOGIKA: the person's quiet hours. The period rule is the server's
// (server/domain/settings/quiet-hours.ts): start is in, end is out, an end before the start crosses
// midnight, equal start and end is an empty period, "weekend" makes the whole Saturday and Sunday quiet.
// The wall clock is read in the person's own time zone.

export const QUIET_KEYS = {
  enabled: "notifications.quiet.enabled",
  startMinute: "notifications.quiet.start_minute",
  endMinute: "notifications.quiet.end_minute",
  weekend: "notifications.quiet.weekend",
} as const;

export type QuietChoice = {
  readonly enabled: boolean;
  readonly startMinute: number;
  readonly endMinute: number;
  readonly weekend: boolean;
};
export type QuietHours = QuietChoice & { readonly timeZone: string };

/** The catalogue's defaults: off, 22:00 to 07:00, weekend not included. */
export const DEFAULT_QUIET: QuietChoice = { enabled: false, startMinute: 1320, endMinute: 420, weekend: false };

/** From the personal values the server answered; a missing or misfit value gives the default. */
export function quietHoursOf(values: PersonalState["values"]): QuietHours {
  const value = (key: string): PersonalValue | undefined => values.get(key)?.value;
  const flag = (key: string, fallback: boolean): boolean => {
    const stored = value(key);
    return typeof stored === "boolean" ? stored : fallback;
  };
  const minute = (key: string, fallback: number): number => {
    const stored = value(key);
    return typeof stored === "number" && Number.isSafeInteger(stored) && stored >= 0 && stored <= 1439 ? stored : fallback;
  };
  return {
    enabled: flag(QUIET_KEYS.enabled, DEFAULT_QUIET.enabled),
    startMinute: minute(QUIET_KEYS.startMinute, DEFAULT_QUIET.startMinute),
    endMinute: minute(QUIET_KEYS.endMinute, DEFAULT_QUIET.endMinute),
    weekend: flag(QUIET_KEYS.weekend, DEFAULT_QUIET.weekend),
    timeZone: oneOf(TIME_ZONES, value(REGION_KEYS.timeZone), DEFAULT_REGION.timeZone),
  };
}

const formats = new Map<string, Intl.DateTimeFormat>();
function wallOf(epochMs: number, timeZone: string): { weekend: boolean; minute: number } {
  let format = formats.get(timeZone);
  if (format === undefined) {
    format = new Intl.DateTimeFormat("en-US", { timeZone, weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
    formats.set(timeZone, format);
  }
  const part: Record<string, string> = {};
  for (const { type, value } of format.formatToParts(epochMs)) part[type] = value;
  return { weekend: part.weekday === "Sat" || part.weekday === "Sun", minute: Number(part.hour) * 60 + Number(part.minute) };
}

/** Is this instant (epoch ms) inside quiet hours? Off, or a bad instant: no. */
export function isQuietAt(quiet: QuietHours, epochMs: number): boolean {
  if (!quiet.enabled || !Number.isFinite(epochMs)) return false;
  const wall = wallOf(epochMs, quiet.timeZone);
  if (quiet.weekend && wall.weekend) return true;
  const { startMinute: start, endMinute: end } = quiet;
  if (start === end) return false;
  return start < end ? wall.minute >= start && wall.minute < end : wall.minute >= start || wall.minute < end;
}

/** 1320 as "22:00", the value of a time field. */
export const timeOfMinute = (minute: number): string =>
  `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;

/** "22:00" as 1320; null for an empty or unreadable field. */
export function minuteOfTime(time: string): number | null {
  const found = /^(\d{2}):(\d{2})$/.exec(time);
  if (found === null) return null;
  const hour = Number(found[1]);
  const minute = Number(found[2]);
  return hour <= 23 && minute <= 59 ? hour * 60 + minute : null;
}

export type QuietHoursView = {
  readonly quiet: QuietHours;
  /** Quiet hours are running now; follows the clock at every whole minute. */
  readonly active: boolean;
  /** Neither the server nor this browser's copy has answered: the values are the defaults. */
  readonly origin: PersonalState["origin"];
};

/** The quiet hours of the signed-in person from the page's one personal store. */
export function useQuietHours(store: PersonalStore = personalStore()): QuietHoursView {
  const [state, setState] = useState(store.snapshot);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const stop = store.subscribe(() => setState(store.snapshot()));
    setState(store.snapshot());
    void store.load();
    return stop;
  }, [store]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      clearTimeout(timer);
      setNow(Date.now());
      timer = setTimeout(tick, 60_000 - (Date.now() % 60_000));
    };
    tick();
    // A hidden tab's timers are throttled: read the clock again on return.
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const quiet = quietHoursOf(state.values);
  return { quiet, active: isQuietAt(quiet, now), origin: state.origin };
}

export const quietText = {
  heading: "Tihi sati",
  hint: "U tihim satima podsjetnici, push obavijesti i e-pošta čekaju kraj razdoblja. Obvezne obavijesti stižu odmah. Vrijeme se računa u vašoj vremenskoj zoni.",
  enabled: "Uključi tihe sate",
  start: "Početak tihih sati",
  end: "Kraj tihih sati",
  weekend: "Cijela subota i nedjelja su tihe",
  active: "Tihi sati su u tijeku.",
  loading: "Učitavanje tihih sati…",
  unavailable: "Tihi sati trenutačno nisu dostupni.",
  retry: "Ponovno učitaj tihe sate",
  save: "Spremi tihe sate",
  saving: "Spremanje…",
  saved: "Tihi sati su spremljeni.",
  failed: "Tihi sati nisu spremljeni. Pokušajte ponovno.",
  signedOut: "Prijava je istekla. Prijavite se ponovno.",
  badTime: "Upišite početak i kraj u obliku 22:00.",
  empty: "Početak i kraj moraju se razlikovati.",
};
