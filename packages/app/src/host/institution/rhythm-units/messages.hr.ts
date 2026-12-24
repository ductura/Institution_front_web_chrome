import { oneDot } from "../../../i18n/date-dot";

/** D-338: the administrator's switch of the rhythm of typing, per faculty. */
export const rhythmUnitsHr = {
  title: "Ritam tipkanja",
  lead: "Fakultet može isključiti bilježenje ritma tipkanja. To vrijedi iznad postavki predmeta i zadatka.",
  /** The row without a faculty: what the university runs itself, what has no known faculty, and mentorships there. */
  rest: "Ostali kolegiji i mentorstva",
  restNote: "Kolegiji koje izvodi samo sveučilište, kolegiji bez upisanog fakulteta i mentorstva.",
  on: "Bilježi se, osim ako ga nastavnik isključi.",
  off: "Ne bilježi se.",
  neverChanged: "Postavka nikad nije mijenjana.",
  changed: (date: string, name: string | null) => oneDot(name === null ? `Zadnja promjena: ${date}.` : `Zadnja promjena: ${name}, ${date}.`),
  turnOff: "Isključi",
  turnOn: "Uključi",
  turnOffFor: (name: string) => `Isključi bilježenje ritma: ${name}`,
  turnOnFor: (name: string) => `Uključi bilježenje ritma: ${name}`,
  dialogTitle: (name: string) => `Ritam tipkanja: ${name}`,
  dialogOff: "Ritam tipkanja više se neće bilježiti ni prikazivati, ni studentu ni nastavniku. Ono što je već zabilježeno ne briše se i opet će se vidjeti ako bilježenje uključite.",
  dialogOn: "O bilježenju će opet odlučivati nastavnik, za predmet ili pojedini zadatak. Ono što je prije zabilježeno opet će se vidjeti.",
  confirmOff: "Isključi bilježenje",
  confirmOn: "Uključi bilježenje",
  cancel: "Odustani",
  saving: "Slanje…",
  savedOff: (name: string) => `Promjena je spremljena na poslužitelju. ${name}: ritam tipkanja više se ne bilježi.`,
  savedOn: (name: string) => `Promjena je spremljena na poslužitelju. ${name}: o bilježenju ritma opet odlučuje nastavnik.`,
  failed: "Promjena nije provedena, postavka je ostala kakva je bila. Pokušajte ponovno.",
  unconfirmed: "Ishod nije moguće potvrditi: postavka je možda promijenjena. Osvježite stranicu i provjerite stanje.",
  invalid: "Poslužitelj nije prihvatio promjenu, postavka je ostala kakva je bila.",
} as const;
