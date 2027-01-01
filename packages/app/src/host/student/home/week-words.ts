import { createContext, useEffect, useRef, useState } from "react";
import { hrCount } from "@ductura/ui";

import { messagesHr } from "../../../../../../locales/hr.ts";
import { useLocale } from "../../../i18n";
import { wordsLine } from "./details";
import { shortDate, shortDateTime, weekdayOf, wholeNumber } from "./format";
import { homeText as t } from "./messages.hr";
import { longDay, shortDay, weekdayName, weekTitle } from "./week";

/** The shape of a Croatian table with any words in it, so the English one has to have every key. */
export type Table<T> = {
  readonly [K in keyof T]: T[K] extends string ? string : T[K] extends readonly string[] ? readonly string[] : Table<T[K]>;
};

const common = {
  loading: t.loading, signedOut: t.signedOut, signIn: t.signIn, errorHeading: t.errorHeading, errorBody: t.errorBody, retry: t.retry,
  detailsLoading: t.detailsLoading, detailsNone: t.detailsNone, detailsUnavailable: t.detailsUnavailable,
  due: t.due, revisionDue: t.revisionDue, extendedDue: t.extendedDue, previousReceipt: t.previousReceipt,
  onRevision: t.mz.onRevision, temporary: t.plan.temporary, suggestedStep: t.plan.suggestedStep,
  instructions: messagesHr.workspace.tabInstructions, continueWriting: "Nastavi pisati",
};

const consultations = {
  mine: "Moje konzultacije", afterStart: "Konzultacije su dostupne nakon početka rada.", pick: "Odaberi rad",
  openReceipt: "Otvori predaju", openWork: "Otvori rad", loading: "Učitavanje…", slots: "Termini", records: "Zapisnici i dogovori",
};

const plainWords = (n: number) => `${wholeNumber(n)} ${hrCount(n, t.wordForms).replace(/^\S+\s/u, "")}`;

/** How the week says days and counts. */
const format = {
  weekdayName, shortDay, longDay, weekTitle, shortDate, shortDateTime, wholeNumber, range: wordsLine,
  /** "17." in the head of a day and in a cell of the month. */
  dayNumber: (day: string) => `${Number(day.slice(8))}.`,
  /** What a screen reader hears after that number: " 12.". */
  monthOf: (day: string) => shortDay(day).slice(shortDay(day).indexOf(" ")),
  /** Ends a day named inside a longer label; the Croatian date already carries its full stop. */
  stop: "",
  weekdayShort: (iso: string) => weekdayOf(iso)?.short ?? "",
  weekHeads: ["Pon", "Uto", "Sri", "Čet", "Pet", "Sub", "Ned"] as readonly string[],
  monthTitle: (day: string) => {
    const title = new Intl.DateTimeFormat("hr", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(day));
    return title.charAt(0).toUpperCase() + title.slice(1);
  },
  inDays: (n: number) => t.mz.endDays.replace("{n}", hrCount(n, t.dayForms)),
  wordCount: plainWords,
  moreSteps: (n: number) => t.week.leftover.more.replace("{count}", hrCount(n, t.week.leftover.stepForms)),
};

type Texts = Table<Omit<typeof t.week, "leftover">> & { readonly leftover: Table<Omit<typeof t.week.leftover, "more" | "stepForms">> };

/** IDN-16: the words of "Moj tjedan". */
export type WeekWords = Table<typeof common> & { readonly week: Texts; readonly consultations: Table<typeof consultations> } & typeof format;

export const weekWordsHr: WeekWords = { ...common, ...format, week: t.week, consultations };

/** The page puts its words here; a part rendered on its own speaks Croatian. */
export const WeekWordsContext = createContext<WeekWords>(weekWordsHr);

let en: WeekWords | null = null;

/**
 * Croatian is here at once; English is a chunk of its own. Null only before the first words. A language changed while
 * the page stands keeps the old words until the new ones arrive. A chunk that cannot be fetched gives Croatian.
 */
export function useWeekWords(): WeekWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./week-words.en").then(
      (chunk) => {
        en = chunk.weekWordsEn;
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

  const ready = !english ? weekWordsHr : (en ?? (failed ? weekWordsHr : null));
  const shown = useRef(ready);
  if (ready !== null) shown.current = ready;
  return shown.current;
}
