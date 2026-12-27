import type { UndoName } from "./undo-steps";

/** What "Poništi" takes back, in the accusative after "Poništava". */
const NAMES: Readonly<Record<UndoName, string>> = {
  paste: "lijepljenje",
  "paste+quotes": "lijepljenje i navodnike",
  "paste+lines": "lijepljenje i spajanje redaka",
  "paste+citation": "lijepljenje i navod",
  quotes: "navodnike",
  lines: "spajanje redaka",
  citation: "navod",
  stash: "odlaganje teksta",
  note: "premještanje teksta u bilješku",
  cut: "izrezivanje",
  drop: "premještanje teksta",
  replace: "zamjenu teksta",
  text: "unos teksta",
  delete: "brisanje",
  format: "oblikovanje",
};

export const undoSentence = (name: UndoName): string => `Poništava ${NAMES[name]}.`;
