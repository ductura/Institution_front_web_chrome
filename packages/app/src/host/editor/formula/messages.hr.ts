// WEB-V21-STEM-FORMULA-DIJALOG, ED-FORMULA-PROZOR: tekstovi dijaloga „Formula” i „Formula u retku”.
import type { FormulaTab, OfferId, ReadyId, SignId } from "./catalogue.ts";

export type FieldText = { label: string; example?: string };

const place = (key: string) => key.split("x").map(Number) as [number, number];

export const formulaDialogHr = {
  drawingLoading: "Učitavanje prikaza formule…",
  drawingFailed: "Prikaz formule nije se učitao. Zapis je sačuvan; provjerite vezu i pokušajte ponovno.",
  title: "Formula",
  inlineTitle: "Formula u retku",
  chemTitle: "Kemijska formula",
  previewLabel: "Pregled formule",
  previewEmpty: "Odaberite oblik ili gotovu formulu. Ovdje se vidi kako će izgledati u radu.",
  tabsLabel: "Što dodajete",
  tabs: {
    basic: "Osnovno", sums: "Sume i integrali", matrices: "Matrice i sustavi",
    signs: "Slova i znakovi", science: "Kemija i jedinice", ready: "Gotove",
  } satisfies Record<FormulaTab, string>,
  signGroups: { greek: "Grčka slova", signs: "Znakovi" },
  intoField: (label: string) => `Dodaje se u polje: ${label}`,
  intoFormula: "Dodaje se u formulu",
  templateNames: {
    fraction: "razlomak", power: "potencija", index: "indeks", root: "korijen", brackets: "zagrade", absolute: "apsolutna vrijednost",
    accent: "oznaka iznad", func: "funkcija", log: "logaritam", binomial: "povrh", text: "običan tekst",
    sum: "suma", product: "umnožak", integral: "integral", indefinite: "neodređeni integral", limit: "limes",
    derivative: "derivacija", partial: "parcijalna derivacija",
    matrix: "matrica 2×2", matrix3: "matrica 3×3", determinant: "determinanta", system: "sustav jednadžbi",
    piecewise: "funkcija po dijelovima", aligned: "poravnate jednadžbe", calculation: "proračun po koracima",
    chem: "kemijska formula", reaction: "reakcija", equilibrium: "ravnotežna reakcija", quantity: "broj i jedinica",
  } satisfies Record<OfferId, string>,
  shapeNames: {
    fraction: "Razlomak", derivative: "Derivacija", root: "Korijen", script: "Potencija i indeks", brackets: "Zagrade", accent: "Oznaka iznad",
    func: "Funkcija", log: "Logaritam", limit: "Limes", binomial: "Povrh", text: "Običan tekst", sum: "Suma ili umnožak",
    integral: "Integral", matrix: "Matrica", cases: "Sustav", aligned: "Poravnate jednadžbe", calculation: "Proračun po koracima", reaction: "Reakcija",
    substance: "Kemijska formula", quantity: "Broj i jedinica",
  },
  signNames: {
    alpha: "alfa", beta: "beta", gamma: "gama", delta: "delta", varepsilon: "epsilon", zeta: "zeta", eta: "eta", theta: "theta",
    iota: "jota", kappa: "kapa", lambda: "lambda", mu: "mi", nu: "ni", xi: "ksi", pi: "pi", rho: "ro", sigma: "sigma", tau: "tau",
    upsilon: "ipsilon", varphi: "fi", chi: "hi", psi: "psi", omega: "omega",
    Gamma: "veliko gama", Delta: "veliko delta", Theta: "veliko theta", Lambda: "veliko lambda", Xi: "veliko ksi", Pi: "veliko pi",
    Sigma: "veliko sigma", Phi: "veliko fi", Psi: "veliko psi", Omega: "veliko omega",
    pm: "plus-minus", cdot: "puta (točka)", times: "puta (križić)", div: "podijeljeno", neq: "nije jednako", approx: "približno jednako",
    equiv: "identično", sim: "slično", leq: "manje ili jednako", geq: "veće ili jednako", ll: "mnogo manje", gg: "mnogo veće",
    propto: "razmjerno", infty: "beskonačno", partial: "parcijalno", nabla: "nabla", in: "je element", notin: "nije element",
    subset: "podskup", cup: "unija", cap: "presjek", emptyset: "prazan skup", forall: "za svaki", exists: "postoji",
    to: "teži prema", Rightarrow: "slijedi", Leftrightarrow: "ako i samo ako", perp: "okomito", parallel: "usporedno", angle: "kut",
    dots: "tri točke", "%": "posto",
  } satisfies Record<SignId, string>,
  readyNames: {
    mean: "Aritmetička sredina", deviation: "Standardna devijacija", zscore: "z-vrijednost", interval: "Interval pouzdanosti",
    pearson: "Pearsonov koeficijent", chi: "Hi-kvadrat", ttest: "t-test", regression: "Linearna regresija",
    normal: "Normalna razdioba", bayes: "Bayesova formula", quadratic: "Kvadratna jednadžba", pythagoras: "Pitagorin poučak",
    interest: "Složene kamate", percent: "Postotak",
  } satisfies Record<ReadyId, string>,
  fields: {
    fraction: { num: { label: "Brojnik", example: "a+b" }, den: { label: "Nazivnik", example: "2" } },
    derivative: { fn: { label: "Funkcija", example: "f" }, var: { label: "Po varijabli", example: "x" } },
    root: { deg: { label: "Stupanj", example: "3" }, body: { label: "Pod korijenom", example: "x+1" } },
    script: { base: { label: "Osnova", example: "x" }, sub: { label: "Indeks (dolje)", example: "i" }, sup: { label: "Potencija (gore)", example: "2" } },
    brackets: { body: { label: "U zagradama", example: "a+b" } },
    accent: { body: { label: "Slovo", example: "x" } },
    func: { arg: { label: "Argument", example: "x" } },
    log: { base: { label: "Baza", example: "10" }, arg: { label: "Argument", example: "x" } },
    limit: { var: { label: "Varijabla", example: "x" }, to: { label: "Teži prema", example: "0" }, body: { label: "Izraz", example: "f(x)" } },
    binomial: { top: { label: "Gore", example: "n" }, bottom: { label: "Dolje", example: "k" } },
    text: { body: { label: "Tekst", example: "ako je" } },
    sum: { from: { label: "Od", example: "i=1" }, to: { label: "Do", example: "n" }, body: { label: "Izraz", example: "x_i" } },
    integral: { from: { label: "Od", example: "0" }, to: { label: "Do", example: "1" }, body: { label: "Izraz", example: "x^2" }, var: { label: "Po varijabli", example: "x" } },
    reaction: { from: { label: "Prije strelice", example: "2H2 + O2" }, over: { label: "Iznad strelice", example: "t" }, to: { label: "Poslije strelice", example: "2H2O" } },
    substance: { body: { label: "Formula tvari", example: "H2SO4" } },
    quantity: { number: { label: "Broj", example: "9,81" }, unit: { label: "Jedinica", example: "m/s^2" } },
  } as Record<string, Record<string, FieldText>>,
  /** Places that are counted: cells of a matrix, rows of a system, steps of a calculation. */
  countedField: (shape: string, key: string): FieldText => {
    if (shape === "matrix") { const [r, c] = place(key); return { label: `${r}. redak, ${c}. stupac` }; }
    const row = Number(key.slice(1));
    if (shape === "cases") return key.startsWith("c") ? { label: `${row}. uvjet`, example: "x > 0" } : { label: `${row}. izraz`, example: "x+y=1" };
    if (shape === "aligned") {
      if (key.startsWith("t")) return { label: `Tekst poslije ${row}. retka`, example: "odakle slijedi" };
      return key.startsWith("l") ? { label: `${row}. redak, lijevo`, example: "x" } : { label: `${row}. redak, desno`, example: "2y+1" };
    }
    return key === "left" ? { label: "Što računate", example: "F" } : { label: `${row}. korak`, example: row === 1 ? "m a" : "12" };
  },
  controls: {
    kind: "Vrsta", degree: "S upisanim stupnjem", sup: "Potencija", sub: "Indeks", partial: "Parcijalna", order: "Red derivacije",
    limits: "S granicama", rows: "Redaka", cols: "Stupaca", steps: "Koraka", conditions: "S uvjetima", numbers: "Brojevi koraka", text: "Tekst između redaka",
    arrow: "Strelica", over: "Uvjet iznad strelice", fewer: (what: string) => `${what}: manje`, more: (what: string) => `${what}: više`,
  },
  choices: {
    round: "( ) oble", square: "[ ] uglate", curly: "{ } vitičaste", bars: "| | ravne", norm: "‖ ‖ dvostruke",
    bar: "crta (sredina)", vec: "strelica (vektor)", hat: "kapica (procjena)", tilde: "tilda", dot: "točka", ddot: "dvije točke", overline: "duga crta",
    sum: "suma", prod: "umnožak", int: "običan", iint: "dvostruki", iiint: "trostruki", oint: "kružni",
    pmatrix: "( ) oble", bmatrix: "[ ] uglate", vmatrix: "| | determinanta", Bmatrix: "{ } vitičaste", matrix: "bez zagrada",
    "->": "→ jedan smjer", "<=>": "⇌ ravnoteža", "<-": "← obrnuto",
    sin: "sin", cos: "cos", tan: "tan", cot: "cot", arcsin: "arcsin", arccos: "arccos", arctan: "arctan", ln: "ln", exp: "exp",
  } as Record<string, string>,
  units: "Česte jedinice",
  dimensions: {
    sum: "Provjerite jedinice. Veličine koje zbrajate ili oduzimate trebaju imati istu dimenziju.",
    equality: "Provjerite jedinice s obje strane jednakosti. Izračunate dimenzije se razlikuju.",
  },
  balanced: "Atomi i naboj jednaki su na obje strane. Ovo je pomoć pri provjeri, ne ocjena.",
  unbalanced: (differences: readonly string[]) => `Strane se razlikuju: ${differences.join("; ")}. Ovo je pomoć pri provjeri, ne ocjena.`,
  difference: (what: string, left: number, right: number) => `${what || "naboj"} lijevo ${left}, desno ${right}`,
  parts: "Dijelovi formule",
  continueAfter: "Nastavi iza ovog dijela",
  nextBlank: "Sljedeće polje",
  emptyPlace: "prazno",
  openNested: (field: string, part: string) => `${field}: otvori dio „${part}”`,
  texOf: (field: string) => `${field}: zapis TeX`,
  blanks: (count: number) => {
    const few = count % 10 >= 2 && count % 10 <= 4 && !(count % 100 >= 12 && count % 100 <= 14);
    const one = count % 10 === 1 && count % 100 !== 11;
    return `Još ${count} ${one ? "prazno mjesto" : few ? "prazna mjesta" : "praznih mjesta"}`;
  },
  undo: "Poništi",
  clear: "Očisti",
  source: "Napišite ili ispravite zapis sami",
  field: "Zapis formule (LaTeX)",
  placeholder: "npr. \\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i",
  counter: (length: number, max: number) => `${length} od ${max} znakova`,
  placeLabel: "Mjesto u radu",
  placeBlock: "U svom retku",
  placeInline: "Unutar rečenice",
  blockOnly: "Proračun po koracima može stajati samo u svom retku.",
  broken: "Zapis formule nije ispravan. Unos je zadržan, ispravite ga.",
  tooLong: (length: number, max: number) => `Zapis je predug: ${length} od najviše ${max} znakova.`,
  refused: "Formulu nije moguće spremiti. Unos je zadržan, provjerite zapis.",
  openWindow: "Otvori u prozoru",
  copyLatex: "LaTeX u međuspremnik",
  copyMathml: "MathML u međuspremnik",
  copyPicture: "Slika u međuspremnik",
  copied: "Kopirano u međuspremnik.",
  copyFailed: "Međuspremnik nije dostupan.",
  pictureStays: "Slika formule ostaje slika i ne pretvara se u zapis. Umetnite je kao sliku ili upišite formulu ovdje.",
  confirm: "Potvrdi",
  cancel: "Odustani",
  close: "Zatvori",
  wordWaiting: "Zapis u Word datoteci slaže se iz zadnje poslane verzije.",
  macros: "Makronaredbe rada",
  macrosHint: "Vrijede za sve formule u radu. Argumenti se u zamjeni pišu kao #1, #2 i tako dalje.",
  macro: (n: number) => `Makronaredba ${n}`,
  macroName: "Naziv",
  macroArgs: "Broj argumenata",
  macroBody: "Zamjena",
  macroAdd: "Dodaj makronaredbu",
  macroRemove: (n: number) => `Ukloni makronaredbu ${n}`,
  macrosSave: "Spremi makronaredbe",
  macrosSaved: "Makronaredbe su upisane u rad.",
  macroRefused: (n: number, why: "name" | "same" | "args" | "body") => `Makronaredba ${n} nije ispravna. ${{
    name: "Naziv počinje znakom \\ i ima samo slova.",
    same: "Druga makronaredba ima isti naziv.",
    args: "Broj argumenata je od 0 do 9.",
    body: "Zamjena mora zatvoriti zagrade, koristiti samo navedene argumente i ne smije pozivati drugu makronaredbu.",
  }[why]}`,
};
export type FormulaDialogText = typeof formulaDialogHr;

// WEB-V21-STEM-FORMULA-UREDNIK: stavka „Formula…” u izborniku Umetni i prikaz formule u tekstu.
export const formulaHostHr = {
  loadFailed: "prikaz formule nije se učitao; zapis je sačuvan",
  tooLarge: "formula je preopsežna za prikaz; zapis je sačuvan",
  pastBudget: "formule u radu zajedno su preopsežne za prikaz; zapis ove je sačuvan",
  insertBlock: "Formula…",
  insertInline: "Formula u retku…",
  editHint: "Kliknite za izmjenu formule.",
  disabledSchema: "Formule i kod traže rad u novom obliku dokumenta.",
  disabledReadOnly: "Rad se ne može uređivati.",
  // ED-128 (prototip acad.js, acChem).
  insertChem: "Kemijska formula…",
  disabledChem: "Područje ovog rada ne nudi kemijske formule.",
} as const;
