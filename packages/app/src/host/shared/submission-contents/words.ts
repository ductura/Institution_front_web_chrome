// TEH-54: the words of the list of what a submission was made of, in both interface languages.
import type { UiLocale } from "@ductura/ui";

const hr = {
  summary: "Elementi predaje: {n}",
  lead: "Uz svaki element stoje verzija i otisak datoteke (SHA-256) iz trenutka predaje.",
  team: "Za timski rad popis obuhvaća samo slike iz teksta.",
  empty: "Popis je prazan.",
  unknown: "Popis elemenata za ovu predaju ne postoji.",
  version: "verzija {n}",
  list: "Otisak popisa (SHA-256)",
  failed: "Popis elemenata predaje trenutačno se ne može učitati.",
  expired: "Prijava je istekla, pa se popis elemenata predaje ne može učitati.",
  retry: "Pokušaj ponovno",
  picture: "Slika",
  drawing: "Crtež",
  dataset: "Skup podataka",
  questionnaire: "Upitnik",
  code: "Kod",
};

export type ContentsWords = { readonly [K in keyof typeof hr]: string };

const en: ContentsWords = {
  summary: "Elements of the submission: {n}",
  lead: "Each element has its version and file fingerprint (SHA-256) from the moment of submission.",
  team: "For team work the list covers only the pictures in the text.",
  empty: "The list is empty.",
  unknown: "There is no list of elements for this submission.",
  version: "version {n}",
  list: "Fingerprint of the list (SHA-256)",
  failed: "The list of submission elements cannot be loaded right now.",
  expired: "Your session has expired, so the list of submission elements cannot be loaded.",
  retry: "Try again",
  picture: "Picture",
  drawing: "Drawing",
  dataset: "Data set",
  questionnaire: "Questionnaire",
  code: "Code",
};

export const contentsWords: Record<UiLocale, ContentsWords> = { hr, en };
