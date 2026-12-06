export const printExportMessages = {
  title: "Pregled ispisa",
  close: "Zatvori",
  // Prototype features.js dlg.print: the intro and the A4 mock (the real pages are laid out in the PDF and the Word file).
  intro: "A4 po FPZG-u: Times New Roman 12, prored 1,5, margine 2,5 cm. Stranice slaže Word pri izvozu.",
  mockLabel: "Shematski prikaz naslovnice i sadržaja",
  university: "Sveučilište u Zagrebu",
  faculty: "Fakultet političkih znanosti",
  untitled: "Bez naslova",
  contents: "Sadržaj",
  bibliography: "Literatura",
  previewLoading: "Pripremam pregled ispisa…",
  previewFailed: "Pregled ispisa nije dostupan.",
  retry: "Pokušaj ponovno",
  openPdf: "Otvori PDF u novoj kartici",
  pdfTitle: "Pregled rada u PDF-u",
  // ED-CIJELI (C-64): the Word file is made on the server from the saved version; the client cannot vouch for its parts.
  docxPartsWaiting: "Naslovnica, izjava, sadržaj, popisi, kazalo i završne bilješke u Word datoteci slažu se iz zadnje poslane verzije pa se ovdje trenutačno ne mogu provjeriti.",
} as const;
