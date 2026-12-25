import { oneDot } from "../../../i18n/date-dot";

/** D-338: the administrator's switch of the rhythm of typing, per faculty. */
export const rhythmUnitsHr = {
  title: "Ritam tipkanja",
  lead: "Fakultet može isključiti bilježenje ritma tipkanja. Bez njega se ne prikazuju ni pauze ni brzina pisanja. Student i nastavnik vide iste brojke. To vrijedi iznad postavki kolegija i zadatka.",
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
  dialogOff: "Ritam tipkanja više se neće bilježiti. Ni student ni nastavnik neće vidjeti ritam, pauze ni brzinu pisanja. Ono što je već zabilježeno ne briše se i opet će se vidjeti ako bilježenje uključite.",
  dialogOn: "O bilježenju će opet odlučivati nastavnik, za kolegij ili pojedini zadatak. Ono što je prije zabilježeno opet će se vidjeti.",
  confirmOff: "Isključi bilježenje",
  confirmOn: "Uključi bilježenje",
  cancel: "Odustani",
  saving: "Slanje…",
  savedOff: (name: string) => `Promjena je spremljena na poslužitelju. ${name}: ritam tipkanja više se ne bilježi.`,
  savedOn: (name: string) => `Promjena je spremljena na poslužitelju. ${name}: o bilježenju ritma opet odlučuje nastavnik.`,
  /** The change went through, and someone has changed the setting again since. */
  overtaken: (name: string) => `Vaša promjena je spremljena na poslužitelju, ali je postavka nakon nje opet promijenjena. ${name}: vrijedi stanje prikazano u popisu.`,
  /** The row after a change whose result could not be read: neither state is claimed. */
  unread: "Trenutačno stanje nije učitano.",
  check: "Učitaj stanje",
  checkFor: (name: string) => `Učitaj stanje bilježenja ritma: ${name}`,
  checked: (name: string) => `Stanje je učitano. ${name}: ono što piše u popisu sada vrijedi.`,
  checkFailed: "Stanje trenutačno nije moguće učitati. Pokušajte ponovno.",
  failed: "Promjena nije provedena, postavka je ostala kakva je bila. Pokušajte ponovno.",
  unconfirmed: "Ishod nije moguće potvrditi: postavka je možda promijenjena. Zatvorite prozor i učitajte stanje.",
  invalid: "Poslužitelj nije prihvatio promjenu, postavka je ostala kakva je bila.",
} as const;
