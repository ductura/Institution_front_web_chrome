// ED-CIJELI plan step 7: texts of the Pregled start screen items "Promjene od zadnjeg slanja" and
// "Sažetak rada na jednoj stranici" (prototype review2.js PRE.chg, r2digest dialog).
export const digestHr = {
  open: "Sažetak rada na jednoj stranici",
  title: "Sažetak rada",
  untitled: "Bez naslova",
  size: (words: string, range: string | null) => (range === null ? `${words} riječi` : `${words} riječi, traži se ${range}`),
  sizeLabel: "Opseg",
  structure: "Struktura",
  chapter: "poglavlje",
  wordsHead: "riječi",
  citationsHead: "navodi",
  noStructure: "Rad još nema poglavlja druge razine.",
  hypotheses: "Hipoteze",
  hypothesesNone: "nisu označene u tekstu",
  conclusion: "Zaključak počinje",
  conclusionNone: "još nije napisan",
  unreadLabel: "Nije u ovom sažetku",
  unread: "Pitanje rada, komentari, literatura i promjene od zadnjeg slanja nedostupni su u ovom prikazu, čeka Poslužitelja.",
  note: "Sažetak se slaže iz rada onakav kakav je sada.",
  copy: "Kopiraj",
  copied: "Kopirano.",
  copyFailed: "Kopiranje nije uspjelo.",
  close: "Zatvori",
  // "Promjene od zadnjeg slanja" (PRE.chg): needs the text of the last sent version against the draft.
  changes: "Promjene od zadnjeg slanja",
  changesNote: "Usporedba nacrta sa zadnjim poslanim tekstom nedostupna je, čeka Poslužitelja (ruta za usporedbu nacrta).",
  changesHint: "Dvije poslane verzije mogu se usporediti u kartici Mentor, „Usporedi s …”.",
} as const;
