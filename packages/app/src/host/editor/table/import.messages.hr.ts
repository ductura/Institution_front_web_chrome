export const tableImportHr = {
  choose: "Uvezi CSV ili .xlsx",
  fileLabel: "Datoteka tablice (.csv, .tsv, .txt ili .xlsx)",
  hint: "Datoteka se čita u pregledniku i ne šalje se nigdje. Najviše 2 MiB, 200 redaka i 26 stupaca. Formule se uvoze kao izračunate vrijednosti.",
  sheets: "Koji list iz datoteke?",
  hidden: " (nije vidljiv u Excelu)",
  refused: "Ovaj sadržaj ne može postati tablica. Ništa nije uvezeno.",
  nothing: "Ništa nije uvezeno.",
  done: (rows: number, columns: number) => `Uvezena je tablica ${rows} × ${columns}. Upišite naslov i izvor.`,
} as const;
