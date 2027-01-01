import { useEffect, useRef, useState } from "react";

import { useLocale } from "../../../../i18n";
import { stepsText } from "./messages.hr";

/** The shape of a Croatian table with any words in it, so the English one has to have every key. */
type Words<T> = { readonly [K in keyof T]: string };
type Frame = typeof stepsText.frame;

export type StepsWords = Words<Omit<typeof stepsText, "frame">> & {
  readonly frame: Words<Omit<Frame, "steps">> & { readonly steps: Words<Frame["steps"]> & readonly string[] };
  /** The instant of a request as the hosts give it ("5. 11. 2026. u 21:14"). */
  readonly when: (at: string) => string;
};

export const stepsWordsHr: StepsWords = { ...stepsText, when: (at) => at };
let en: StepsWords | null = null;

/**
 * IDN-16: the words of the submission's frame in the interface language. Croatian is here at once; English is a
 * chunk of its own. Null only before the first words. A language changed while the screen stands keeps the old
 * words until the new ones arrive. A chunk that cannot be fetched gives Croatian.
 */
export function useStepsWords(): StepsWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./words.en").then(
      (chunk) => {
        en = chunk.stepsWordsEn;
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

  const ready = !english ? stepsWordsHr : (en ?? (failed ? stepsWordsHr : null));
  const shown = useRef(ready);
  if (ready !== null) shown.current = ready;
  return shown.current;
}
