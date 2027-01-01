// IDN-16: the English chunk of the declaration, loaded only for an English interface.
import { formatDateTime } from "@ductura/ui";

import { chatDialogTextEn, correctionTextEn, declarationStepTextEn } from "./messages.en";
import type { DeclarationWords } from "./words";

export const declarationWordsEn: DeclarationWords = {
  step: declarationStepTextEn,
  chat: chatDialogTextEn,
  correction: correctionTextEn,
  notRequired: "This assignment does not require a declaration.",
  at: (iso) => formatDateTime(iso, "en", { timeZone: "Europe/Zagreb" }),
};
