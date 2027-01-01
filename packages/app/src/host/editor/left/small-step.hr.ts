export const smallStepHr = {
  open: "Zapelo je? Mali korak",
  label: "Mali korak",
  failed: "Korak se sada ne može učitati. Provjeri vezu i pokušaj ponovno.",
  another: "Drugi korak",
  show: "Pokaži u tekstu",
  figure: {
    table: (n: string) => `Napišite tri rečenice o tablici ${n}.`,
    image: (n: string) => `Napišite tri rečenice o slici ${n}.`,
  },
  empty: "Zapišite jednu rečenicu: što će čitatelj doznati u ovom poglavlju?",
  hole: "Riješite jedno mjesto koje ste označili uglatom zagradom.",
  task: (task: string) => `Napravite samo ovaj zadatak: ${task}`,
  question: (question: string) => `Odgovorite s dvije rečenice: ${question}`,
  more: "Dodajte jedan kratak odlomak o onome što još nedostaje.",
} as const;
