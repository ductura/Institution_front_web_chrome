// ED-POB-92: texts of the offer to add the pictures a paste from Word left out.
export const pasteImagesHr = {
  // A caption already begins with "Slika 1."
  one: (name: string) => (name ? `${/^slika/iu.test(name) ? "" : "Slika "}„${name}” nije stigla iz Worda.` : "Slika nije stigla iz Worda."),
  many: (count: number, name: string) => `Slike koje nisu stigle iz Worda: ${count}. ${name ? `Prva je „${name}”.` : "Krenite od prve."}`,
  why: "Na njezinu je mjestu oznaka. Spremite sliku iz Worda na računalo i odaberite je ovdje.",
  pick: "Odaberi sliku…",
  retry: "Pokušaj ponovno",
  later: "Kasnije",
  tableHint: "U ćeliji je ostala oznaka slike. Za dodavanje slike odaberite mjesto izvan tablice pa „Umetni” i „Slika”.",
  pickerLabel: "Odaberi sliku iz Worda (PNG, JPEG ili WebP, do 12 MB)",
  uploading: "Slika iz Worda se učitava…",
  placed: "Slika je umetnuta na svoje mjesto.",
  refused: "Slika se ne može umetnuti na ovo mjesto. Oznaka je ostala u tekstu.",
  stale: "Tekst se u međuvremenu promijenio, pa slika nije umetnuta.",
  formulaOffer: "Zalijepljeno je kao slika. Ako je to formula, možete je upisati.",
  writeFormula: "Upiši kao formulu",
  keepPicture: "Ostavi sliku",
} as const;
