import { useEffect, useRef, useState } from "react";

import { useLocale } from "../../../../i18n";
import { reviewText } from "./messages.hr";

/** The Croatian table with any words in it, so the English one has to have every key. */
export type ReviewWords = { readonly [K in keyof typeof reviewText]: string };

let en: ReviewWords | null = null;

/**
 * IDN-16: the words of the revision review in the interface language. Croatian is here at once; English is a
 * chunk of its own. Null only before the first words; a language change keeps the old words until the new ones
 * arrive, so an open group stays open. A chunk that cannot be fetched gives Croatian.
 */
export function useReviewWords(): ReviewWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./messages.en").then(
      (chunk) => {
        en = chunk.reviewTextEn;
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

  const ready = !english ? reviewText : (en ?? (failed ? reviewText : null));
  const shown = useRef<ReviewWords | null>(ready);
  if (ready !== null) shown.current = ready;
  return shown.current;
}
