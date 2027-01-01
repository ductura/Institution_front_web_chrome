import { useEffect, useRef, useState } from "react";

import type { UiLocale } from "@ductura/ui";
import { useLocale } from "../../../../i18n";
import { atOf } from "../steps/time";
import { withdrawText } from "../withdraw/messages.hr";
import { historyText } from "./messages.hr";

/** The shape of a Croatian table with any words in it, so the English one has to have every key. */
type Words<T> = { readonly [K in keyof T]: string };

export type AfterWords = {
  readonly locale: UiLocale;
  readonly history: Words<typeof historyText>;
  readonly withdraw: Words<typeof withdrawText>;
  /** "5. 11. 2026. u 21:14" or its English form, always Europe/Zagreb. */
  readonly at: (iso: string) => string;
};

export const afterWordsHr: AfterWords = { locale: "hr", history: historyText, withdraw: withdrawText, at: atOf };
let en: AfterWords | null = null;

/**
 * IDN-16: the words of the screen after submission in the interface language. Croatian is here at once; English
 * is a chunk of its own. Null only before the first words. A language changed while the screen stands keeps the
 * old words until the new ones arrive, so nothing the screen holds (receipts, an open dialog) is removed. A chunk
 * that cannot be fetched gives Croatian.
 */
export function useAfterWords(): AfterWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./en").then(
      (chunk) => {
        en = chunk.afterWordsEn;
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

  const ready = !english ? afterWordsHr : (en ?? (failed ? afterWordsHr : null));
  const shown = useRef(ready);
  if (ready !== null) shown.current = ready;
  return shown.current;
}
