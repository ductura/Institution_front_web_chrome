export const importMessages = {
  // The sample's import dialog: title "Uvezi tekst", button "Umetni tekst", the word count of the file in its infoBox.
  title: "Uvezi tekst",
  note: "Umetnut će se običan tekst na kraj rada. Oblikovanje, tablice i slike se ne prenose. Uvoz će ostati zabilježen kao uvezen tekst, uz vrijeme uvoza i Vašu izjavu.",
  words: (count: number) => `${count} riječi`,
  body: "Tekst",
  bodyHint: "Zalijepite tekst. Odlomke odvojite praznim retkom.",
  file: "Ili datoteka (.txt, .md)",
  declaration: "Potvrđujem da je ovo moj tekst, nastao prije prelaska na Ducturu.",
  submit: "Umetni tekst",
  importing: "Uvozim…",
  cancel: "Odustani",
  done: (count: number) => `Uvezeno ${count} riječi, označeno kao uvezeno.`,
  empty: "Nema teksta za uvoz.",
  needDeclaration: "Potvrdite izjavu da biste uvezli tekst.",
  badFile: "Datoteka mora biti običan tekst (.txt ili .md).",
  failed: "Tekst nije umetnut. Pokušajte ponovno.",
  tooLarge: "Datoteka je prevelika. Uvoz je ograničen na 200 000 znakova.",
} as const;
