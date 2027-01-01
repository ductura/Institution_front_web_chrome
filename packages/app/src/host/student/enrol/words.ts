import { useEffect, useRef, useState } from "react";

import { useLocale } from "../../../i18n";
import { hostText } from "../../../text";
import { coursePageText } from "../courses/messages.hr";
import { studentHostHr } from "../i18n/messages.hr";
import { enrolledToast } from "../toast/messages.hr";
import { enrolErrors, enrolText } from "./messages.hr";

/** The shape of a Croatian table with any words in it, so the English one has to have every key. */
type Table<T> = { readonly [K in keyof T]: T[K] extends string ? string : Table<T[K]> };

export type EnrolWords = {
  /** The shared texts of the enrolment: form, refusals, and the step after it. */
  readonly shared: Table<typeof studentHostHr.student.enroll>;
  readonly own: Table<typeof enrolText>;
  /** The prototype's texts of the refusals it names; they win over the shared ones. */
  readonly refusals: Table<typeof enrolErrors>;
  readonly signIn: string;
  readonly loading: string;
  readonly myCourses: string;
  readonly enrolled: (courseName?: string) => string;
};

export const enrolWordsHr: EnrolWords = {
  shared: studentHostHr.student.enroll,
  own: enrolText,
  refusals: enrolErrors,
  signIn: studentHostHr.student.signIn,
  loading: hostText.loading,
  myCourses: coursePageText.back,
  enrolled: enrolledToast,
};
let en: EnrolWords | null = null;

/**
 * IDN-16: the words of the enrolment in the interface language. Croatian is here at once; English is a chunk of its
 * own. Null only before the first words. A language changed while the page stands keeps the old words until the new
 * ones arrive, so a typed code stays. A chunk that cannot be fetched gives Croatian.
 */
export function useEnrolWords(): EnrolWords | null {
  const { locale } = useLocale();
  const [failed, setFailed] = useState(false);
  const [, loaded] = useState(false);
  const english = locale === "en";

  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./words.en").then(
      (chunk) => {
        en = chunk.enrolWordsEn;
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

  const ready = !english ? enrolWordsHr : (en ?? (failed ? enrolWordsHr : null));
  const shown = useRef(ready);
  if (ready !== null) shown.current = ready;
  return shown.current;
}
