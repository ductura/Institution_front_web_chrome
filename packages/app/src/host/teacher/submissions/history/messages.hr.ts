export const historyText = {
  title: "Povijest predaja i povlačenja",
  caption: "Predaje i povlačenja rada, od najnovijeg",
  submitted: "Predano",
  withdrawn: "Povučeno",
  afterDeadline: "(nakon roka)",
  eventMeta: (attempt: number, revision: number, time: string) => `Pokušaj ${attempt}, revizija ${revision}, ${time}`,
  withheldMeta: (attempt: number, revision: number) => `Pokušaj ${attempt}, revizija ${revision}`,
  withheldNote: "Vremena predaje i povlačenja vide se kad se prikažu imena studenata.", // nacrt (ARH-S8c)
  empty: "Još nema predaja ni povlačenja.",
  loading: "Učitavam povijest.",
  unavailable: "Povijest trenutačno nije dostupna. Pokušajte ponovno.",
  notFound: "Zadatak nije pronađen.",
  retry: "Pokušaj ponovno",
  settingLabel: "Student smije povući predaju dok rok traje",
  settingHint: "Svako povlačenje se bilježi i vidi se u povijesti. Isključenje vrijedi za nova povlačenja.",
  settingSaved: "Postavka je zapisana na poslužitelju.",
  settingForbidden: "Postavku može promijeniti samo nastavnik zadatka.",
  settingUnknown: "Nije poznato je li postavka zapisana. Osvježite stanje prije novog pokušaja.",
  settingUnavailable: "Nije moguće provjeriti smije li student povući predaju.",
  saving: "Zapisuje se…",
} as const;

/** The history mounted beside the submissions table (PIL-D3-NASTAVNIK). */
export const historyMountText = {
  column: "Povijest",
  open: "Povijest",
  openFor: (student: string) => `Povijest predaja: ${student}`,
  close: "Zatvori povijest",
} as const;
