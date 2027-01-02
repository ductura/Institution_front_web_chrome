import { useEffect, useState } from "react";

import { useLocale } from "../../../i18n";
import { calendarFeedMessages } from "./messages.hr";

// Keep the provider names, order and required entries while allowing translated instructions.
type CalendarDestinations<T> = {
  readonly [I in keyof T]: T[I] extends { readonly name: infer Name; readonly steps: string }
    ? { readonly name: Name; readonly steps: string } : T[I];
};

/** The keys of the Croatian table with any words in them, so the English one has to have every key. */
export type CalendarWords = {
  readonly [K in keyof typeof calendarFeedMessages]: (typeof calendarFeedMessages)[K] extends string
    ? string : K extends "destinations"
      ? CalendarDestinations<(typeof calendarFeedMessages)[K]>
      : (typeof calendarFeedMessages)[K];
};
/** The keys whose word is a plain line of text. */
export type CalendarLine = { [K in keyof CalendarWords]: CalendarWords[K] extends string ? K : never }[keyof CalendarWords];

let en: CalendarWords | null = null;

/**
 * IDN-16: the words of the calendar link in the interface language. English is a chunk of its own, so the
 * settings page does not grow. Null while it loads, so an English interface shows no Croatian for that moment;
 * a chunk that cannot be fetched gives Croatian, so the section is not left empty.
 */
export function useCalendarWords(): { words: CalendarWords | null; dates: "hr-HR" | "en-GB" } {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./messages.en").then(
      (m) => {
        en = m.calendarFeedMessagesEn;
        if (live) loaded(true);
      },
      () => {
        if (live) setFailed(true);
      },
    );
    return () => {
      live = false;
    };
  }, [english]);

  const words = !english ? calendarFeedMessages : (en ?? (failed ? calendarFeedMessages : null));
  return { words, dates: words === en && en !== null ? "en-GB" : "hr-HR" };
}
