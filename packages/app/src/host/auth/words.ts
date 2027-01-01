import { useEffect, useRef, useState } from "react";

import { useLocale } from "../../i18n";
import { accountSecondFactorMessages } from "../account/messages.hr";
import { secondFactorMessages } from "./messages.hr";

/** The shape of a Croatian table with any words in it, so the English one has to have every key. */
type Words<T> = { readonly [K in keyof T]: T[K] extends string ? string : Words<T[K]> };

export type SecondFactorWords = {
  readonly auth: Words<typeof secondFactorMessages>;
  readonly account: Words<typeof accountSecondFactorMessages>;
};

const hr: SecondFactorWords = { auth: secondFactorMessages, account: accountSecondFactorMessages };
let en: SecondFactorWords | null = null;

/**
 * IDN-16: the words of the second factor in the interface language. Croatian is here at once; English is a
 * chunk of its own, loaded the first time it is needed, so the signed-in page does not grow. Null only before
 * the first words: an English interface shows nothing for that moment rather than Croatian. A language changed
 * while the screen stands keeps the old words until the new ones arrive, because removing the screen would lose
 * what it holds (the recovery codes are shown only once, a typed code). A chunk that cannot be fetched gives
 * Croatian, because an empty confirmation screen would leave the person with no way on.
 */
export function useSecondFactorWords(): SecondFactorWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void Promise.all([import("./messages.en"), import("../account/messages.en")]).then(
      ([auth, account]) => {
        en = { auth: auth.secondFactorMessagesEn, account: account.accountSecondFactorMessagesEn };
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

  const ready = !english ? hr : (en ?? (failed ? hr : null));
  const shown = useRef(ready);
  if (ready !== null) shown.current = ready;
  return shown.current;
}
