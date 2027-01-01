// Interface copy of the read-only view of a submitted v4 document (WEB-V21-STEM-NASTAVNIK-PRIKAZ).
export const v4ViewMessages = {
  formulaInvalid: "Formulu nije moguće prikazati; prikazan je izvorni zapis.",
  formulaPastBudget: "Formule u radu zajedno su preopsežne za prikaz; za ovu je prikazan izvorni zapis.",
  formulaTooLarge: "Formula je preopsežna za prikaz; prikazan je izvorni zapis.",
  codeLabel: "Blok koda",
  musicLabel: "Notni zapis",
  codeNoLanguage: "bez jezika",
  codeRunNote: "Kod se ovdje ne izvršava.",
  boxKinds: {
    definition: "Definicija", theorem: "Teorem", lemma: "Lema", corollary: "Korolar",
    example: "Primjer", remark: "Napomena", proof: "Dokaz",
  },
  tableLabel: "Tablica",
  imageLabel: "Slika",
  source: "Izvor",
  footnoteMark: (number: number): string => `Bilješka ${number}`,
  footnotesTitle: "Bilješke",
  literatureTitle: "Literatura",
  chapter: (number: string): string => `poglavlje ${number}`,
  crossReference: "[upućivanje]",
  pageBreak: "Prijelom stranice",
  blockChange: { added: "Dodano", removed: "Uklonjeno", changed: "Promijenjeno" },
} as const;
