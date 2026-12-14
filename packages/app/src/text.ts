// The few texts of the host itself; every other text comes from locales/hr.ts
// through the screens. text.test.ts runs them through the forbidden terms scan
// (Ductus PRODUCT §5), as the scan does for locales/.
export const hostText = {
  loading: "Učitavanje…",
  signingIn: "Preusmjeravanje na prijavu preko AAI@EduHr…",
  sessionUnavailableTitle: "Prijavu nije bilo moguće provjeriti",
  sessionUnavailable: "Poslužitelj ustanove trenutačno ne odgovara. Pokušajte ponovno za nekoliko minuta.",
  pending: "Ovaj prikaz još nije spojen na poslužitelj ustanove.",
  noRole: "Ovaj račun još nema ulogu u ustanovi. Ulogu dodjeljuje administrator ustanove.",
  // E-1 (paritet 2101): the states of /prijava that the catalogues do not carry.
  signInRedirecting: "Preusmjeravamo Vas na AAI@EduHr",
  signInNoRoleTitle: "Prijava je uspjela",
  signInNoRoleBody: "Ovaj račun još nema dodijeljenu ulogu, pa se Vaš prostor ne može otvoriti.",
  signOutFailed: "Odjava nije uspjela. Pokušajte ponovno.",
  signOutConfirmedTitle: "Odjavljeni ste iz Ducture",
  signOutProviderPending: "Dovršavamo odjavu iz sustava AAI@EduHr.",
  signOutAll: "Odjavi sve sesije",
  signIn: "Prijava",
  // HOST-T3: the label of N-13 (WEB-1113) until locales/ has its catalogue.
  deadlineExtensions: "Produljenje roka",
  mentorshipRequest: "Zahtjev za mentorstvo",
  practiceJournal: "Dnevnik prakse",
  // WEB-NASLOVI-SVE: the part of a work's tab title, "<naziv rada> — Pisanje" / "— Predaja".
  // PROTO-OZNAKE-KOPIRAJ (Daniel 30. 11.): the logo's name follows the prototype and @ductura/ui (sideShell.home).
  homeLabelStudent: "Ductura, studentska početna",
  homeLabelTeacher: "Ductura, nastavnička početna",
  homeLabelAdmin: "Ductura, početna ustanove",
  titleWriting: "Pisanje",
  titleSubmission: "Predaja",
  qualMaterials: "Gradivo za kodiranje",
  questionnaires: "Upitnici",
  qualExport: "Izvoz kodiranja",
  qualCoding: "Kodiranje",
  questionnaireExport: "Izvoz odgovora upitnika",
  mentorPracticeJournal: "Dnevnik prakse studenata",
  workTeam: "Moj tim",
  addinWord: "Poveži dokument iz Worda",
  workTeams: "Timovi na zadatku",
  teacherPeerReview: "Recenzija među studentima",
  teacherCodeTests: "Testovi uz zadatak",
  peerReview: "Recenzija radova",
  peerReviewReceived: "Primljene recenzije",
  peerReviewWork: "Recenzija rada",
} as const;
