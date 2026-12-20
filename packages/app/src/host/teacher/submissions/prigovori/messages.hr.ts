// NF-N-PRIGOVOR-WEB: the list of objections to the assessments of one assignment, on the page of its submissions.
// Alphabetical by student; no order by the work, no number about time or rhythm. Invented examples only.
export const objectionsListHr = {
  heading: "Prigovori na procjenu",
  lead: "Prigovori studenata na objavljene procjene ovog zadatka. Odgovara se u pregledu rada.",
  loading: "Učitavanje prigovora…",
  unavailable: "Prigovori trenutačno nisu dostupni.",
  retry: "Pokušaj ponovno",
  forbidden: "Nemate pristup prigovorima ovog zadatka.",
  notFound: "Zadatak nije pronađen.",
  none: "Nema prigovora.",
  wholeAssessment: "Cijela procjena",
  unknownCriterion: "Kriterij",
  stateLabel: "Stanje",
  states: { received: "Zaprimljen, čeka odgovor", answered: "Odgovoreno", corrected: "Procjena ispravljena" },
  answerLink: "Odgovori u pregledu rada",
  viewLink: "Otvori pregled rada",
  noWork: "Rad nije povezan s ovim prigovorom.",
} as const;
