// WEB-1402: the text of "Započni rad" on the assignment card.
export const startWorkText = {
  start: "Započni rad",
  starting: "Otvara se…",
  /** The button's accessible name, so two cards never offer two buttons of the same name. */
  startFor: "Započni rad: {title}",
  opened: "Rad je otvoren.",
  language: "Jezik rada: {language}",
  rules: "Pravila fakulteta: verzija {version}",
  languages: { hr: "hrvatski", en: "engleski" },
  template: "Predložak fakulteta (verzija {version}). Odjeljaka: {sections}.",
  templateSignedOut: "Sesija je istekla. Prijavite se ponovno da vidite predložak.",
  templateUnavailable: "Predložak fakulteta trenutačno nije dostupan.",
  titleFields: { title: "Naslov", author: "Autor", mentor: "Mentor", course: "Kolegij", date: "Datum" },
  /** Next to the button, before the click, on an assignment with the team's shared document (PRODUCT §5, rule 6). */
  shared: "Započinjete zajednički rad: sve što je u njemu, i ono što ste već napisali, vide svi članovi tima.",
  sharedUnknown: "Nije poznato je li ovo zajednički rad tima. Ako jest, sve što je u njemu vide svi članovi tima.",
  unknown: "Nije poznato je li rad započet. Pokušajte ponovno; otvorit će se isti rad.",
} as const;
