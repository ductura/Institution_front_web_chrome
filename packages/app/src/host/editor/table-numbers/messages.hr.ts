/** ED-POB-168 (EF-157): numbers of a sentence against the table it mentions. */
export const tableNumbersHr = {
  title: (n: number) => `Brojke kojih nema u tablici (${n})`,
  intro: "Rečenica spominje tablicu, a ove brojke u njoj nema. Zbroj, razlika, udio i zaokruženje broje se kao slaganje. Ako je podatak iz drugog dijela rada, to je u redu.",
  clear: "Svaka brojka iz rečenica koje spominju tablicu slaže se s tablicom.",
  changed: "Tekst se u međuvremenu promijenio. Popis se osvježava.",
} as const;
