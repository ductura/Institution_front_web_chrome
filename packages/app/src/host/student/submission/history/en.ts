// IDN-16: the English chunk of the screen after submission, loaded only for an English interface.
import { formatDateTime } from "@ductura/ui";
import { historyTextEn } from "./messages.en";
import { withdrawTextEn } from "../withdraw/messages.en";
import type { AfterWords } from "./words";

export const afterWordsEn: AfterWords = {
  locale: "en",
  history: historyTextEn,
  withdraw: withdrawTextEn,
  at: (iso) => formatDateTime(iso, "en", { timeZone: "Europe/Zagreb" }),
};
