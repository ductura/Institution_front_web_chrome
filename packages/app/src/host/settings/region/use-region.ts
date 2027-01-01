"use client";

import { useMemo } from "react";

import { formatDate, formatDateTime, formatTime, type UiLocale } from "@ductura/ui";

import type { PersonalStore } from "../personal/store";
import { usePersonalSetting } from "../personal/use-personal-setting";
import { DEFAULT_REGION, dateOptions, formatDeadline, REGION_KEYS, regionOf, zoneOffset, type Region } from "./region";

type Instant = Date | string | number;

export type RegionFormat = {
  readonly region: Region;
  readonly date: (instant: Instant) => string;
  readonly time: (instant: Instant) => string;
  readonly dateTime: (instant: Instant) => string;
  readonly deadline: (instant: Instant) => string;
  readonly offset: (instant: Instant) => string;
};

/**
 * The person's region from their personal settings (POST-WEB-REGIJA), and the
 * date formatters bound to it. Screens that show a date to the person use
 * these; exports and the evidence keep calling the plain formatters.
 */
export function useRegion(locale: UiLocale, store?: PersonalStore): RegionFormat {
  const timeZone = usePersonalSetting(REGION_KEYS.timeZone, DEFAULT_REGION.timeZone, store).value;
  const dateFormat = usePersonalSetting(REGION_KEYS.dateFormat, DEFAULT_REGION.dateFormat, store).value;
  const timeFormat = usePersonalSetting(REGION_KEYS.timeFormat, DEFAULT_REGION.timeFormat, store).value;
  const weekStart = usePersonalSetting(REGION_KEYS.weekStart, DEFAULT_REGION.weekStart, store).value;
  return useMemo(() => {
    const region = regionOf({ timeZone, dateFormat, timeFormat, weekStart });
    const options = dateOptions(region);
    return {
      region,
      date: (instant) => formatDate(instant, locale, options),
      time: (instant) => formatTime(instant, { ...options, locale }),
      dateTime: (instant) => formatDateTime(instant, locale, options),
      deadline: (instant) => formatDeadline(instant, locale, region),
      offset: (instant) => zoneOffset(instant, region.timeZone),
    };
  }, [locale, timeZone, dateFormat, timeFormat, weekStart]);
}
