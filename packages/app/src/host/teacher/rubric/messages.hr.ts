// WEB-V17-RUBRIC-FORM: texts of the rubric field in the assignment form. No points, sum or ranking is named.
export const rubricFormHr = {
  heading: "Kriteriji ocjenjivanja",
  note: "Neobavezno. Do 12 kriterija, svaki s tri razine opisa. Student ih vidi u uređivaču dok piše rad. Razine nemaju bodove.",
  empty: "Kriteriji nisu zadani.",
  add: "Dodaj kriterij",
  limit: "Najviše 12 kriterija.",
  remove: (n: number) => `Ukloni kriterij ${n}`,
  criterion: (n: number) => `Kriterij ${n}`,
  title: "Naziv kriterija",
  level: (n: number) => `Razina ${n}`,
  label: "Oznaka razine",
  descriptor: "Opis razine",
  addDescriptor: "Dodaj opis",
  required: "Obavezno polje.",
  tooLong: (max: number) => `Najviše ${max} znakova.`,
  summary: "Kriteriji nisu potpuni: ispunite označena polja.",
  review: (n: number) => (n === 1 ? "1 kriterij" : `${n} kriterija`),
  reviewLabel: "Kriteriji",
  none: "Nisu zadani",
  failed: {
    failed: "Kriteriji nisu spremljeni na poslužitelju. Zadatak je objavljen bez kriterija.",
    unconfirmed: "Zadatak je objavljen, ali nije potvrđeno jesu li kriteriji spremljeni na poslužitelju. Provjerite ih na stranici zadatka.",
    conflict: "Kriteriji nisu spremljeni na poslužitelju jer već postoje u drugoj verziji. Zadatak je objavljen.",
    signedOut: "Kriteriji nisu spremljeni na poslužitelju jer ste odjavljeni. Zadatak je objavljen.",
  },
} as const;

/** Rubric on the edit page and the "take over" action. No points, sum, grade or ranking is named. */
export const rubricLiveHr = {
  heading: "Kriteriji ocjenjivanja zadatka",
  version: (n: number) => (n === 0 ? "Kriteriji još nisu spremljeni na poslužitelju." : `Trenutačna verzija kriterija: ${n}`),
  loading: "Učitavanje kriterija…",
  unavailable: "Kriteriji trenutačno nisu dostupni.",
  missing: "Zadatak više nije dostupan.",
  signedOut: "Prijava je istekla.",
  retry: "Pokušaj ponovno",
  save: "Spremi kriterije",
  saving: "Spremanje kriterija…",
  saved: (n: number) => `Kriteriji su spremljeni na poslužitelju (verzija ${n}).`,
  nothing: "Dodajte barem jedan kriterij.",
  summary: "Kriteriji nisu potpuni: ispunite označena polja.",
  failed: "Kriteriji nisu spremljeni na poslužitelju. Pokušajte ponovno.",
  unconfirmed: "Nije potvrđeno jesu li kriteriji spremljeni na poslužitelju. Osvježite stranicu i provjerite prije nego što pokušate ponovno.",
  conflict: "Kriteriji su u međuvremenu promijenjeni u drugoj verziji. Vaše izmjene nisu poslane; prikazana je trenutačna verzija.",
} as const;

export const rubricTakeHr = {
  action: "Preuzmi rubriku iz drugog zadatka",
  assignment: "Zadatak iz kojeg se preuzima",
  choose: "Odaberite zadatak",
  loading: "Učitavanje zadataka…",
  empty: "Nemate drugih zadataka.",
  take: "Preuzmi kriterije",
  taking: "Preuzimanje…",
  cancel: "Odustani",
  replaces: "Preuzeti kriteriji zamjenjuju kriterije u obrascu. Možete ih urediti prije spremanja.",
  taken: (n: number) => `Preuzeto kriterija: ${n}. Provjerite ih i uredite prije spremanja.`,
  none: "Odabrani zadatak nema kriterija.",
  unavailable: "Popis zadataka ili kriteriji trenutačno nisu dostupni.",
  notTeacher: "Za preuzimanje je potreban nastavnički račun.",
  missing: "Odabrani zadatak više nije dostupan.",
  signedOut: "Prijava je istekla.",
} as const;

/** OC-31: built-in templates of a rubric. */
export const rubricTemplateHr = {
  action: "Počni od predloška",
  label: "Predložak kriterija",
  choose: "Odaberite predložak",
  take: "Primijeni predložak",
  cancel: "Odustani",
  editable: "Sve možete urediti prije spremanja.",
  replaces: "Predložak zamjenjuje kriterije u obrascu. Možete ih urediti prije spremanja.",
  taken: (name: string) => `Primijenjen je predložak: ${name}. Kriteriji još nisu spremljeni na poslužitelju.`,
} as const;
