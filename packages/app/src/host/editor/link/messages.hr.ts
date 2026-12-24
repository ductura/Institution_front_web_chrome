// ED-127: tekstovi poveznice (prototip acad.js, acLink i acLinkDel).
export const linkHr = {
  insert: "Poveznica na označeni tekst",
  remove: "Ukloni poveznicu",
  title: "Poveznica",
  open: "Otvori",
  edit: "Uredi",
  text: "Tekst",
  // The sample's dialog: field "Poveznica" with the placeholder "https://", the button "Umetni" and its own refusal.
  address: "Poveznica",
  placeholder: "https://",
  save: "Umetni",
  keep: "Spremi",
  cancel: "Odustani",
  noSelection: "Najprije označite tekst koji će biti poveznica.",
  invalid: "Upiši cijelu poveznicu s https:// ili http://.",
  unavailable: "Poveznica radi u radovima s novim oblikom dokumenta.",
  done: "Poveznica je dodana.",
  removed: "Poveznica je uklonjena, tekst je ostao.",
  unlinkTitle: "Ukloni poveznicu",
  none: "Nema običnih poveznica u radu.",
  keepText: "Zadrži tekst",
  noLink: "Kursor nije u poveznici. Stavite ga u poveznicu koju želite ukloniti.",
} as const;
