import { useEffect, useRef, useState } from "react";
import { hrCount } from "@ductura/ui";

import { useLocale } from "../../../i18n";
import { weekdayOf } from "../home/format";
import { homeText } from "../home/messages.hr";
import { deadlinesCalendarText } from "./messages.hr";

/** The shape of a Croatian table with any words in it, so the English one has to have every key. */
type Table<T> = { readonly [K in keyof T]: string };

type HomeKey =
  | "loading" | "signedOut" | "signIn" | "errorHeading" | "errorBody" | "retry"
  | "icsButton" | "icsNote" | "icsAllSubmitted" | "icsDone" | "icsNone" | "icsCourses" | "icsNoCourse" | "icsFailed";

export type DeadlineWords = {
  readonly page: Table<typeof deadlinesCalendarText>;
  readonly home: Table<Pick<typeof homeText, HomeKey>>;
  readonly months: readonly string[];
  /** The heading of one month of the sheet; `month` is 1 to 12. */
  readonly month: (month: number, year: string) => string;
  readonly leafDay: (day: string) => string;
  readonly weekday: (iso: string) => string | undefined;
  readonly count: (n: number) => string;
  /** The first word of an event's name in the calendar file. */
  readonly event: string;
};

export const deadlineWordsHr: DeadlineWords = {
  page: deadlinesCalendarText,
  home: homeText,
  months: homeText.mz.months,
  month: (month, year) => `${homeText.mz.months[month - 1]} ${year}.`,
  leafDay: (day) => `${day}.`,
  weekday: (iso) => weekdayOf(iso)?.short,
  count: (n) => hrCount(n, homeText.desk.deadlineForms),
  event: "Rok",
};
let en: DeadlineWords | null = null;

/**
 * IDN-16: the words of "Rokovi u kalendar" in the interface language. Croatian is here at once; English is a chunk of
 * its own. Null only before the first words. A language changed while the page stands keeps the old words until the
 * new ones arrive, so a choice of courses stays. A chunk that cannot be fetched gives Croatian.
 */
export function useDeadlineWords(): DeadlineWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./words.en").then(
      (chunk) => {
        en = chunk.deadlineWordsEn;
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

  const ready = !english ? deadlineWordsHr : (en ?? (failed ? deadlineWordsHr : null));
  const shown = useRef(ready);
  if (ready !== null) shown.current = ready;
  return shown.current;
}
