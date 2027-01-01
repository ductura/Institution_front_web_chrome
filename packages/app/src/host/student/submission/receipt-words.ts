import type { UiLocale } from "@ductura/ui";
import { useEffect, useRef, useState } from "react";

import { useLocale } from "../../../i18n";
import { receiptText } from "./receipt/messages.hr";
import { revisionText } from "./revision/messages.hr";
import { atOf, utcAtOf, zonedOf } from "./steps/time";
import { thousands } from "./submit/model";

/** The shape of a Croatian table with any words in it, so the English one has to have every key. */
type Words<T> = { readonly [K in keyof T]: string };

export type ReceiptWords = {
  readonly locale: UiLocale;
  readonly receipt: Words<typeof receiptText>;
  readonly revision: Words<typeof revisionText>;
  /** An instant in Europe/Zagreb; `zoned` adds the offset. */
  readonly at: (iso: string) => string;
  readonly zoned: (iso: string) => string;
  /** The same instant on the UTC clock; null when the text is no instant. */
  readonly utcAt: (iso: string) => string | null;
  /** A whole number with the language's thousands separator. */
  readonly count: (n: number) => string;
};

export const receiptWordsHr: ReceiptWords = {
  locale: "hr", receipt: receiptText, revision: revisionText, at: atOf, zoned: zonedOf, utcAt: utcAtOf, count: thousands,
};
let en: ReceiptWords | null = null;

/**
 * IDN-16: the words of the receipt and the revision in the interface language. Croatian is here at once; English
 * is a chunk of its own. Null only before the first words. A language changed while the screen stands keeps the
 * old words until the new ones arrive, so nothing the screen holds is removed. A chunk that cannot be fetched
 * gives Croatian.
 */
export function useReceiptWords(): ReceiptWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./receipt-words.en").then(
      (chunk) => {
        en = chunk.receiptWordsEn;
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

  const ready = !english ? receiptWordsHr : (en ?? (failed ? receiptWordsHr : null));
  const shown = useRef(ready);
  if (ready !== null) shown.current = ready;
  return shown.current;
}
