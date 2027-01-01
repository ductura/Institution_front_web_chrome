import { useEffect, useRef, useState } from "react";

import { useLocale } from "../../../../i18n";
import { checksText } from "../summary/messages.hr";
import { atOf } from "../submit/model";
import { chatDialogText, correctionText, declarationStepText } from "./messages.hr";

/** The shape of a Croatian table with any words in it, so the English one has to have every key. */
type Table<T> = { readonly [K in keyof T]: string };

export type DeclarationWords = {
  readonly step: Table<typeof declarationStepText>;
  readonly chat: Table<typeof chatDialogText>;
  readonly correction: Table<typeof correctionText>;
  readonly notRequired: string;
  /** Shown beside the faculty's text, which is not translated; null where the interface is in its language. */
  readonly officialNote: string | null;
  /** The declared help from people as the ports word it, in the interface language; the student's own words stay. */
  readonly humanHelp: (text: string) => string;
  readonly at: (iso: string) => string;
};

export const declarationWordsHr: DeclarationWords = {
  step: declarationStepText, chat: chatDialogText, correction: correctionText, notRequired: checksText.declarationNotRequired, at: atOf,
  officialNote: null, humanHelp: (text) => text,
};
let en: DeclarationWords | null = null;

/**
 * IDN-16: the words of the declaration in the interface language. Croatian is here at once; English is a chunk of
 * its own. Null only before the first words. A language changed while the page stands keeps the old words until the
 * new ones arrive, so nothing typed, chosen or opened is removed. A chunk that cannot be fetched gives Croatian.
 */
export function useDeclarationWords(): DeclarationWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./words.en").then(
      (chunk) => {
        en = chunk.declarationWordsEn;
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

  const ready = !english ? declarationWordsHr : (en ?? (failed ? declarationWordsHr : null));
  const shown = useRef(ready);
  if (ready !== null) shown.current = ready;
  return shown.current;
}
