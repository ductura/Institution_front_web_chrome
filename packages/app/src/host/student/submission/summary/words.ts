import { useEffect, useState } from "react";

import { messagesHr } from "../../../../../../../src/lib/i18n/messages.hr.ts";
import { useLocale } from "../../../../i18n";
import { summaryText, trackText } from "./messages.hr";

/** The shape of a Croatian table with any words in it, so the English one has to have every key. */
type Table<T> = { readonly [K in keyof T]: T[K] extends (...args: infer A) => string ? (...args: A) => string : string };

const NOTE_ERRORS = ["noteEmpty", "noteTooLong", "noteUnknown", "noteExpired", "noteRefused"] as const;
type NoteError = (typeof NOTE_ERRORS)[number];

export type SummaryWords = {
  readonly notes: Table<typeof summaryText.notes>;
  readonly noteErrors: Readonly<Record<NoteError, string>>;
  readonly track: Table<typeof trackText>;
  readonly observed: string;
  readonly declared: string;
  readonly span: string;
  readonly when: string;
};

export const summaryWordsHr: SummaryWords = {
  notes: summaryText.notes,
  noteErrors: messagesHr.beforeSubmit,
  track: trackText,
  observed: summaryText.observed,
  declared: summaryText.declared,
  span: summaryText.sessions.span,
  when: summaryText.pastes.when,
};

/** The note's line in the language of `words`; the shared checks answer in Croatian. */
export function noteErrorIn(words: SummaryWords, text: string | undefined): string | undefined {
  const key = NOTE_ERRORS.find((k) => summaryWordsHr.noteErrors[k] === text);
  return key === undefined ? text : words.noteErrors[key];
}

let en: SummaryWords | null = null;

/** IDN-16: Croatian at once; English is a chunk of its own, and Croatian stays if it cannot be fetched. */
export function useSummaryWords(): SummaryWords {
  const english = useLocale().locale === "en";
  const [, loaded] = useState(false);
  useEffect(() => {
    if (!english || en !== null) return;
    let live = true;
    void import("./words.en").then(
      (chunk) => {
        en = chunk.summaryWordsEn;
        if (live) loaded(true);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [english]);
  return english && en !== null ? en : summaryWordsHr;
}
