import { useEffect, useRef, useState } from "react";

import { useLocale } from "../../../i18n";
import { shortDate } from "./format";
import { homeText } from "./messages.hr";
import { panelHr, type PanelWords } from "./panel-words";
import { listHr, type ListWords } from "./list-words";

/** The shape of a Croatian table with any words in it, so the English one has to have every key. */
type Table<T> = { readonly [K in keyof T]: string };

/** IDN-16: the words of the student's home that are translated so far; each step of the translation adds to it. */
export type HomeWords = {
  readonly offline: Table<typeof homeText.offline>;
  readonly date: (iso: string) => string;
  readonly panel: PanelWords;
  readonly list: ListWords;
};

export const homeWordsHr: HomeWords = { offline: homeText.offline, date: shortDate, panel: panelHr, list: listHr };
let en: HomeWords | null = null;

/**
 * Croatian is here at once; English is a chunk of its own. Null only before the first words. A language changed while
 * the page stands keeps the old words until the new ones arrive. A chunk that cannot be fetched gives Croatian.
 */
export function useHomeWords(): HomeWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./words.en").then(
      (chunk) => {
        en = chunk.homeWordsEn;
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

  const ready = !english ? homeWordsHr : (en ?? (failed ? homeWordsHr : null));
  const shown = useRef(ready);
  if (ready !== null) shown.current = ready;
  return shown.current;
}
