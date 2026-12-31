/** ED-POB-168 (EF-157): numbers of a sentence against the table it mentions. */
export const tableNumbersHr = {
  title: (n: number) => `Brojke kojih nema u tablici (${n})`,
  intro: "Rečenica spominje tablicu, a ove brojke u njoj nema. Zbroj, razlika, udio i zaokruženje broje se kao slaganje. Ako je podatak iz drugog dijela rada, to je u redu.",
  clear: "Uspoređene brojke slažu se s tablicom, izravno ili kao zbroj, razlika, udio ili zaokruženje.",
  untitled: "Brojke prema tablici",
  unchecked: "Nijedna brojka nije uspoređena s tablicom.",
  scope: "Uspoređuju se postoci, brojke s mjernom jedinicom i broj ispitanika ili odgovora veći od 10, u rečenicama koje spominju tablicu. Ostale brojke, približne vrijednosti i rečenice s navodom izvora provjerite sami.",
  changed: "Tekst se u međuvremenu promijenio. Popis se osvježava.",
} as const;
