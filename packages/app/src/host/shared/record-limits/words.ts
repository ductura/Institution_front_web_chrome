import { useEffect, useState } from "react";

import { useLocale } from "../../../i18n";
import { recordLimitsMessages } from "./messages.hr";

/** The shape of the Croatian table with any words in it, so the English one has to have every key. */
export type RecordLimitsWords = {
  readonly [K in keyof typeof recordLimitsMessages]: (typeof recordLimitsMessages)[K] extends string ? string : readonly string[];
};

let en: RecordLimitsWords | null = null;

/**
 * IDN-16: the limits of the record in the interface language. English is a chunk of its own; until it is here,
 * and if it cannot be fetched, the Croatian text stands, so the block is never missing or empty.
 */
export function useRecordLimitsWords(): RecordLimitsWords {
  const { locale } = useLocale();
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./messages.en").then(
      (chunk) => {
        en = chunk.recordLimitsEn;
        if (live) loaded(true);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [english]);

  return english && en !== null ? en : recordLimitsMessages;
}
