// IDN-16: the English chunk of the process summary, loaded only for an English interface.
import { messagesEn } from "../../../../../../../src/lib/i18n/messages.en.ts";
import { notesTextEn, trackTextEn, trackWordsEn } from "./messages.en";
import type { SummaryWords } from "./words";

export const summaryWordsEn: SummaryWords = {
  notes: notesTextEn,
  noteErrors: messagesEn.beforeSubmit,
  track: trackTextEn,
  ...trackWordsEn,
};
