// "Brzi izvor" (NF2-P7, sources2.js).
export const quickSourceHr = {
  identifier: "DOI, ISBN ili poveznica",
  hint: "Upišite DOI ili ISBN pa odaberite Dohvati podatke. Poslužitelju se šalje samo identifikator.",
  lookup: "Dohvati podatke",
  scan: "Skeniraj crtični kod",
  scanning: "Čitam crtični kod…",
  scanUnsupported: "Ovaj preglednik ne čita crtične kodove. Upišite ISBN s poleđine knjige.",
  scanNone: "Na slici nije pronađen crtični kod. Slikajte poleđinu knjige izbliza.",
  scanFailed: "Crtični kod se ne može pročitati. Upišite ISBN ručno.",
  searching: "Dohvaćam podatke…",
  found: "Podaci su dohvaćeni. Provjerite ih prije spremanja.",
  invalid: "Upišite DOI (npr. 10.1234/…) ili ISBN.",
  notFound: "Izvor nije pronađen, unesite ga ručno.",
  unavailable: "Dohvat podataka trenutačno nije dostupan. Izvor možete unijeti ručno.",
  offline: "Dohvat traži vezu s mrežom. Izvor možete unijeti ručno.",
  failed: "Dohvat podataka nije uspio. Pokušajte ponovno ili unesite izvor ručno.",
} as const;
