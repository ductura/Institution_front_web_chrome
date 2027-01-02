import { useEffect, useState } from "react";

import { useLocale } from "../../../i18n";
import { securityKeyMessages } from "./messages.hr";

/** The keys of the Croatian table with any words in them, so the English one has to have every key. */
export type SecurityKeyWords = { readonly [K in keyof typeof securityKeyMessages]: string };

let en: SecurityKeyWords | null = null;

/**
 * IDN-16: the words of "Sigurnosni ključ" in the interface language. English is a chunk of its own. Null while
 * it loads, so an English interface shows no Croatian for that moment; a chunk that cannot be fetched gives
 * Croatian, so the page is not left empty.
 */
export function useSecurityKeyWords(): SecurityKeyWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./messages.en").then(
      (m) => {
        en = m.securityKeyMessagesEn;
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

  return !english ? securityKeyMessages : (en ?? (failed ? securityKeyMessages : null));
}
