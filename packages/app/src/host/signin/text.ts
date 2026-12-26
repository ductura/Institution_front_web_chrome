// P-15 (NF-1, E-1a): the texts of /prijava that the shared catalogues do not carry.
// Kept beside the screen: the catalogue sections are other lanes'. Decision A-5:
// the coordinator is the faculty administrator, so the text names that role. The
// refused text does not claim a cause, since the login route does not give one (N-19).
import type { UiLocale } from "@ductura/ui";

export type SignInText = {
  readonly refusedTitle: string;
  readonly refusedBody: string;
  readonly refusedContact: string;
  readonly unavailableTitle: string;
  readonly noRoleWho: string;
  readonly noRoleContact: string;
  readonly helpAccessBody: string;
  readonly compromisedTitle: string;
  readonly compromisedSelf: string;
  readonly compromisedContact: string;
  readonly wrongAccountTitle: string;
  readonly wrongAccountSelf: string;
  readonly wrongAccountContact: string;
  readonly wrongAccountRefused: string;
  readonly unconfirmedTitle: string;
  readonly unconfirmedBody: string;
  readonly unconfirmedStudent: string;
  readonly unconfirmedStaff: string;
};

const hr: SignInText = {
  refusedTitle: "Prijava je odbijena",
  refusedBody: "Vaš račun AAI@EduHr nema pristup ovom prostoru. To nije kvar prijave i ponovni pokušaj ga neće promijeniti.",
  refusedContact: "Javite se koordinatoru (administratoru fakulteta) na svojoj ustanovi.",
  unavailableTitle: "AAI@EduHr trenutačno ne odgovara",
  noRoleWho: "Ulogu dodjeljuje administrator fakulteta.",
  noRoleContact: "Javite se koordinatoru (administratoru fakulteta) na svojoj ustanovi.",
  helpAccessBody: "Javite se koordinatoru (administratoru fakulteta) na svojoj ustanovi.",
  compromisedTitle: "Mislite li da se netko drugi koristi Vašim računom?",
  compromisedSelf: "Promijenite lozinku računa AAI@EduHr kod svoje matične ustanove. Zatim se prijavite i izvan uređivača zadatka odaberite „Odjava” pa „Odjavi sve sesije”.",
  compromisedContact: "Javite se službi za korisnike svoje matične ustanove i koordinatoru (administratoru fakulteta).",
  wrongAccountTitle: "Prijavili ste se krivim računom?",
  wrongAccountSelf: "Ako ste prijavljeni, odaberite „Odjava”. Zatim zatvorite sve prozore preglednika i prijavite se drugim računom AAI@EduHr.",
  wrongAccountContact: "Ako i ispravnim računom ne vidite svoj prostor, javite se koordinatoru (administratoru fakulteta) na svojoj ustanovi.",
  wrongAccountRefused: "Zatvorite sve prozore preglednika i prijavite se drugim računom.",
  unconfirmedTitle: "Uloga još nije potvrđena",
  unconfirmedBody: "Prijava sustavom AAI@EduHr je uspjela, ali Vaš račun još nema potvrđenu ulogu u ustanovi.",
  unconfirmedStudent: "Ako ste student, upišite se u kolegij kodom koji ste dobili od nastavnika. Nakon upisa otvara se Vaš prostor.",
  unconfirmedStaff: "Ako ste nastavnik ili osoblje ustanove, Vaša uloga čeka potvrdu administratora ustanove. Kad je potvrdi, Vaš se prostor otvara pri sljedećoj prijavi.",
};

const en: SignInText = {
  refusedTitle: "Sign-in refused",
  refusedBody: "Your AAI@EduHr account has no access to this space. This is not a sign-in fault and trying again will not change it.",
  refusedContact: "Contact the coordinator (the faculty administrator) at your institution.",
  unavailableTitle: "AAI@EduHr is not responding right now",
  noRoleWho: "Roles are assigned by the faculty administrator.",
  noRoleContact: "Contact the coordinator (the faculty administrator) at your institution.",
  helpAccessBody: "Contact the coordinator (the faculty administrator) at your institution.",
  compromisedTitle: "Do you think someone else is using your account?",
  compromisedSelf: "Change the password of your AAI@EduHr account at your home institution. Then sign in and, outside the assignment editor, choose \"Sign out\" and then \"Sign out of all sessions\".",
  compromisedContact: "Contact the service desk of your home institution and the coordinator (the faculty administrator).",
  wrongAccountTitle: "Signed in with the wrong account?",
  wrongAccountSelf: "If you are signed in, choose \"Sign out\". Then close all browser windows and sign in with your other AAI@EduHr account.",
  wrongAccountContact: "If you cannot see your space with the right account either, contact the coordinator (the faculty administrator) at your institution.",
  wrongAccountRefused: "Close all browser windows and sign in with another account.",
  unconfirmedTitle: "Your role is not confirmed yet",
  unconfirmedBody: "You signed in with AAI@EduHr, but your account has no confirmed role at the institution yet.",
  unconfirmedStudent: "If you are a student, join a course with the code your teacher gave you. Your space opens once you have joined.",
  unconfirmedStaff: "If you are a teacher or institution staff, your role is waiting for the institution administrator to confirm it. Once confirmed, your space opens the next time you sign in.",
};

export const signInText = { hr, en } as const;

/** The table of the interface language; Croatian for any other. */
export function signInTextFor(locale: UiLocale | string): SignInText {
  return locale === "en" ? en : hr;
}
