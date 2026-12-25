"use client";

// How many columns the chart may hold: a phone has room for fewer that can still be pressed with a finger.
import { useSyncExternalStore } from "react";

import { MOST_PERIODS, MOST_SESSIONS } from "../../shared/session-groups/groups";

const NARROW = "screen and (max-width: 720px)";
const WIDE_CHART = { sessions: MOST_SESSIONS, periods: MOST_PERIODS } as const, NARROW_CHART = { sessions: 11, periods: 11 } as const;
const query = () => (typeof window.matchMedia === "function" ? window.matchMedia(NARROW) : null);
const subscribe = (changed: () => void) => { const media = query(); media?.addEventListener("change", changed); return () => media?.removeEventListener("change", changed); };

export const useMostColumns = () => useSyncExternalStore(subscribe, () => (query()?.matches ? NARROW_CHART : WIDE_CHART), () => WIDE_CHART);
