// WEB-V21-STEM-FORMULA-DIJALOG: tekstovi dijaloga „Formula” i „Formula u retku”.
export const formulaDialogHr = {
  title: "Formula",
  inlineTitle: "Formula u retku",
  hint: "Odaberite oblik i ispunite prazna mjesta (□). Za prijelaz koristite „Sljedeće polje” ili Tab.",
  nextBlank: "Sljedeće polje",
  inlineHint: "Stoji unutar rečenice, bez broja.",
  field: "Zapis (LaTeX); možete ga i sami upisati",
  placeholder: "npr. \\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i",
  previewLabel: "Pregled formule",
  previewEmpty: "Ovdje se vidi kako formula izgleda.",
  templates: "Oblici",
  templateNames: {
    fraction: "razlomak",
    root: "korijen",
    sum: "suma",
    integral: "integral",
    chem: "kemijska formula",
    quantity: "broj i jedinica",
    calculation: "proračun po koracima",
    matrix: "matrica 2×2",
  },
  holes: "Popunite sva prazna mjesta (□) ili ih obrišite.",
  broken: "Zapis formule nije ispravan. Unos je zadržan, ispravite ga.",
  tooLong: (length: number, max: number) => `Zapis je predug: ${length} od najviše ${max} znakova.`,
  counter: (length: number, max: number) => `${length} od ${max} znakova`,
  refused: "Formulu nije moguće spremiti. Unos je zadržan, provjerite zapis.",
  confirm: "Spremi",
  cancel: "Odustani",
  wordWaiting: "Zapis formule u Word datoteci slaže se iz zadnje poslane verzije pa se ovdje trenutačno ne može provjeriti.",
} as const;

// WEB-V21-STEM-FORMULA-UREDNIK: stavka „Formula…” u izborniku Umetni i prikaz formule u tekstu.
export const formulaHostHr = {
  insertBlock: "Formula…",
  insertInline: "Formula u retku…",
  editHint: "Dvaput kliknite za izmjenu formule.",
  disabledSchema: "Formule i kod traže rad u novom obliku dokumenta.",
  disabledTool: "Područje ovog rada ne nudi formule.",
  disabledReadOnly: "Rad se ne može uređivati.",
  // ED-128 (prototip acad.js, acChem).
  insertChem: "Kemijska formula…",
  disabledChem: "Područje ovog rada ne nudi kemijske formule.",
} as const;
