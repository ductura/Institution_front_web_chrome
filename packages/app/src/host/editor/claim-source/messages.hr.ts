export const claimSourceHr = {
  action: "Traži izvor",
  dialogTitle: "Traži izvor",
  note: "U polju je tekst iz rada. Po potrebi ga skratite na ključne riječi. Šalje se samo ono što piše u polju, i to tek kad pokrenete pretragu ili otvorite poveznicu.",
  linksLabel: "Pretražite i u:",
  none: "Označite tvrdnju ili postavite pokazivač u rečenicu za koju tražite izvor.",
} as const;

// E11: claim, page and proof.
export const claimEvidenceHr = {
  title: "Tvrdnje, stranice i dokazi",
  small: "Ima li navedena stranica priloženi dokaz",
  run: "Usporedi s dokazima",
  again: "Usporedi ponovno",
  loading: "Učitavam dokaze…",
  none: "U tekstu još nema navoda.",
  proof: (page: string) => `Priložen je dokaz sa stranice ${page}.`,
  noProof: (page: string) => `Za stranicu ${page} nema priloženog dokaza. Provjerite tvrdnju u izvoru.`,
  noPage: "Navod nema stranicu.",
  unknown: "Dokazi uz ovaj izvor trenutačno se ne mogu učitati.",
  show: (page: string) => `Prikaži dokaz, str. ${page}`,
  others: "Dokazi s drugih stranica istog izvora:",
  image: (page: string) => `Dokaz sa stranice ${page}`,
  imageFailed: "Slika dokaza nije učitana. Pokušajte ponovno.",
  jump: "Idi na tvrdnju",
  choosePdf: "Odaberi PDF i otvori stranicu",
  pdfField: (source: string) => `PDF izvora: ${source}`,
  openPdf: (page: number) => `Otvori ${page}. stranicu PDF-a`,
  closePdf: "Zatvori PDF",
  pdfNote: "PDF ostaje na uređaju i ne pamti se. Broj stranice u PDF-u može se razlikovati od otisnutog: po potrebi listajte.",
  dismiss: "Preskoči ovu provjeru",
  restore: (n: number) => `Vrati preskočene (${n})`,
  notSaved: "Preskočene provjere nije moguće zapamtiti na ovom uređaju.",
} as const;
