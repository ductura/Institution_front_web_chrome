// R-14: questions about the moments of the record. Facts and an open question; nothing about who wrote the text.
import { countHr } from "../../../../../../src/lib/i18n/hr";

export const momentQuestionsHr = {
  title: "Pitanja iz nastanka rada",
  intro: "Iz zabilježenih trenutaka. Nastavnik i student vide ista pitanja istim redom.",
  practice: "Za vježbu odgovorite naglas pa otvorite trenutak. Rad se ne mijenja i ništa se ne šalje.",
  loading: "Učitavam trenutke…",
  unavailable: "Trenutke trenutačno nije moguće učitati.",
  none: "U zapisu nema trenutaka za ova pitanja.",
  open: "Otvori trenutak",
  save: "Spremi pitanje",
  saved: "Pitanje je dodano",
  paste: (when: string, characters: number): string =>
    `${when}: u rad je zalijepljen tekst od ${countHr(characters, "znaka", "znaka", "znakova")}. Odakle je i kako ste ga uklopili u rad?`,
  assistant: (when: string): string => `${when}: u rad je prenesen tekst iz pomoćnika. Što ste od njega zadržali, a što promijenili?`,
  imported: (when: string): string => `${when}: u rad je uvezen tekst. Odakle je i što ste s njim dalje radili?`,
} as const;
