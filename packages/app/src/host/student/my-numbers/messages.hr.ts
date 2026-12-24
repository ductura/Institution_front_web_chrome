/** F4-PM2-R20 (M7.13, A-10): "Moj rad u brojkama". Student only; figures from saved versions, no rhythm, no comparison (D-63). */
/** Croatian plural: one (1, 21, 31…), few (2–4, 22–24…), many (5–20, 25–30…). */
function plural(n: number, one: string, few: string, many: string): string {
  const ten = n % 10;
  const hundred = n % 100;
  if (ten === 1 && hundred !== 11) return one;
  if (ten >= 2 && ten <= 4 && (hundred < 12 || hundred > 14)) return few;
  return many;
}

export const myNumbersText = {
  title: "Moj rad u brojkama",
  // One sentence over all the works of the page, so it holds for an own and for a shared work (D-334, D-342).
  lead: "Brojke su iz verzija spremljenih na poslužitelju; iste verzije vidi i nastavnik. Kod zajedničkog rada brojke pripadaju radu, a ne vama osobno, i vide ih svi sadašnji članovi tima. Ne ulaze u predaju ni izvoz.",
  loading: "Učitavam brojke…",
  empty: "Još nemate rada. Brojke se pojave kad počnete pisati.",
  signedOut: "Sesija je istekla. Prijavite se ponovno.",
  unavailable: "Brojke trenutačno nisu dostupne.",
  retry: "Pokušaj ponovno",
  notAvailable: "Nije dostupno",
  versions: "Verzije na poslužitelju",
  versionsMore: (n: number) => `${n} ili više`,
  days: "Dani s verzijom na poslužitelju",
  daysMore: (n: number) => `${n} ili više`,
  // The unit after the number (DIZ-POPIS-RADOVI): 1 verzija na poslužitelju, 2 verzije, 5 verzija;
  // 1 dan pisanja, 2 dana pisanja. After "ili više" the genitive plural.
  versionsUnit: (n: number, more: boolean) => (more ? "verzija na poslužitelju" : plural(n, "verzija na poslužitelju", "verzije na poslužitelju", "verzija na poslužitelju")),
  daysUnit: (n: number, more: boolean) => (more ? "dana pisanja" : plural(n, "dan pisanja", "dana pisanja", "dana pisanja")),
  daysLeft: "Dani do roka",
  dueToday: "Rok je danas",
  duePassed: "Rok je prošao",
  daysLeftValue: (n: number) => String(n),
  submitted: "Predano",
  milestones: "Poglavlja i koraci",
  milestonesValue: (done: number, total: number) => `${done} od ${total} odobreno`,
  stateSubmitted: "Predano",
} as const;
