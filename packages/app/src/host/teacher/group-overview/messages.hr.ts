export const groupTitle = (name: string): string => /^grupa(\s|$)/i.test(name) ? name : `Grupa ${name}`;

// "Pregled grupe" (FUN-GRUPA-WEB): interface text of the teacher's page of one group.
export const groupOverviewMessages = {
  title: groupTitle,
  titleFallback: "Pregled grupe",
  lead: "Studenti ove grupe, stanje rada po zadatku i tko još nije predao. Popis je poredan po prezimenu.",
  loading: "Učitavanje pregleda grupe…",
  unavailable: "Pregled grupe trenutačno nije dostupan. Pokušajte ponovno.",
  retry: "Pokušaj ponovno",
  openOverview: (group: string): string => `Pregled grupe ${group}`,
  backToRoster: "Popis studenata",
  notFoundTitle: "Grupa nije pronađena",
  notFoundBody: "U ovom kolegiju nema studenata u traženoj grupi ili je ne vidite.",
  countsHeading: "Predano i nepredano po zadatku",
  submittedCount: (n: number): string => `Predano: ${n}`,
  notSubmittedCount: (n: number): string => `Nepredano: ${n}`,
  unknownCount: (n: number): string => `Stanje nije poznato: ${n}`,
  missingHeading: "Tko još nije predao",
  everyoneSubmitted: "Svi studenti ove grupe su predali.",
  noAssignments: "Za ovu grupu nema zadataka.",
  studentsHeading: "Studenti grupe",
  noName: "Ime nije dostupno",
  noWorks: "Nema zadataka.",
  fallbackWork: "Zadatak",
  workType: { seminar_paper: "Seminarski rad", essay: "Esej" } as Readonly<Record<string, string>>,
  state: {
    submitted: "Predano",
    started: "U tijeku",
    notStarted: "Nije započeto",
    unknown: "Stanje rada nije poznato",
  },
} as const;
