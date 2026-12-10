// FUN-ETAPE-PREDAJA-WEB: texts of the student's "Etape" on "Moji radovi". Nothing here counts words, days or rhythm.
export const courseStagesText = {
  title: "Etape",
  lead: "Etape koje je odredio nastavnik kolegija. Predajete ih zasebno, a nastavnik ih odobrava ili vraća na doradu.",
  loading: "Učitavanje etapa…",
  empty: "Nijedan Vaš rad trenutačno nema etapa.",
  unavailable: "Etape trenutačno nisu dostupne.",
  signedOut: "Prijava je istekla. Prijavite se ponovno.",
  retry: "Pokušaj ponovno",
  noDue: "Rok nije određen",
  due: "Rok",
  submittedAt: "Predano",
  approvedAt: "Odobreno",
  revisionComment: "Napomena nastavnika",
  revisionDue: "Rok dorade",
  states: { not_submitted: "Nije predano", submitted: "Predano, čeka nastavnika", revision_requested: "Vraćeno na doradu", approved: "Odobreno" },
  submit: "Predaj etapu",
  // The name starts with the visible text, so it always contains it (WCAG 2.5.3, axe label-content-name-mismatch).
  submitFor: (visible: string, title: string) => `${visible}: ${title}`,
  resubmit: "Predaj etapu ponovno",
  submitting: "Slanje etape…",
  workLabel: (title: string) => `Etape rada: ${title}`,
  notices: {
    saved: "Etapa je predana. Nastavnik je može odobriti ili vratiti na doradu.",
    changed: "Etapa se u međuvremenu promijenila. Prikaz je osvježen, pogledajte stanje i pokušajte ponovno.",
    unknown: "Nije potvrđeno je li etapa predana. Osvježite prikaz prije novog pokušaja.",
    sessionExpired: "Prijava je istekla. Prijavite se ponovno.",
  },
} as const;
