// Interface copy of the teacher's submissions table and the submitted version (WEB-1502).
import { submissionStyleHr } from "../../shared/submission-style/messages.hr";

export const submissionsMessages = {
  pageTitle: "Predaje zadatka",
  pageLead: "Predane verzije rada po studentu. Predana verzija otvara se samo za čitanje, a svako otvaranje se bilježi.",
  title: "Predaje",
  caption: "Predane verzije rada",
  student: "Student",
  unnamedStudent: (order: number): string => `Student ${order}`,
  revision: "Revizija",
  time: "Vrijeme predaje",
  /** Stands for the whole line while names are hidden (ARH-S8c). */
  timeHidden: "Vrijeme predaje se ne prikazuje",
  tag: "Oznaka",
  late: "Poslije roka",
  /** The card's button; its name is this text with the student, so the visible text stays part of the name. */
  open: "Otvori verziju",
  /** The card's link to the teacher's work page (comments and revision) of this student. */
  openWork: "Otvori rad",
  openShort: "Otvori",
  more: (student: string | number): string => `Više radnji: ${student}`,
  side: "Postavke i izvoz zadatka",
  pending: "Potvrda predaje još nije vezana.",
  empty: "Još nema predaja.",
  loading: "Učitavam predaje.",
  unavailable: "Predaje nije bilo moguće učitati. Pokušaj ponovno.",
  signedOut: "Sesija je istekla. Prijavi se ponovno.",
  notFound: "Predana verzija nije pronađena.",
  noAccess: "Predaje ovog zadatka vide samo nastavnici zadatka. Zadatak nije pronađen među Vašim zadacima.",
  retry: "Pokušaj ponovno",
  versionTitle: "Predana verzija",
  versionNote: "Predana verzija je samo za čitanje.",
  versionLoading: "Učitavam predanu verziju.",
  styleFailed: submissionStyleHr.failed,
  replay: "Reprodukcija predane verzije",
  replayLoading: "Provjeravamo zapis predane verzije.",
  replayWithheld: "Zapis nastajanja vidi se kad se prikažu imena studenata.", // nacrt (ARH-S8c)
  replayUnavailable: "Zapis nije moguće povezati s ovom predajom. Radna verzija nije prikazana.",
  replayEmpty: "Predana verzija nema zabilježenih promjena.",
  versionChanged: "Predaja se promijenila. Osvježite popis i otvorite novu verziju.",
  refresh: "Osvježi predaje",
  unreadable: "Ovu verziju nije moguće prikazati u ovom pregledu.",
  close: "Zatvori",
} as const;
