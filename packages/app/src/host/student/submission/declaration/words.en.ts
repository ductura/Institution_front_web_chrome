// IDN-16: the English chunk of the declaration, loaded only for an English interface.
import { formatDateTime } from "@ductura/ui";

import { statementMessages } from "../../statement/messages.hr";
import { chatDialogTextEn, correctionTextEn, declarationStepTextEn } from "./messages.en";
import type { DeclarationWords } from "./words";

// The same kinds as statementMessages.helpKinds; the statement form itself is not translated yet.
const HELP: Readonly<Record<keyof typeof statementMessages.helpKinds, string>> = {
  none: "Nobody helped me",
  proofreading: "Proofreading or copy editing",
  content: "Help with the content",
  other: "Other",
};

const humanHelp = (text: string): string => {
  for (const [kind, label] of Object.entries(statementMessages.helpKinds)) {
    if (text === label || text.startsWith(`${label}: `)) return HELP[kind as keyof typeof HELP] + text.slice(label.length);
  }
  return text;
};

export const declarationWordsEn: DeclarationWords = {
  step: declarationStepTextEn,
  chat: chatDialogTextEn,
  correction: correctionTextEn,
  notRequired: "This assignment does not require a declaration.",
  officialNote: "The faculty’s text is official and is given in Croatian.",
  humanHelp,
  at: (iso) => formatDateTime(iso, "en", { timeZone: "Europe/Zagreb" }),
};
