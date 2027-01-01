import type { NotificationBellLabels } from "@ductura/ui";

import type { AnyInboxKind, DigestGroup } from "./inbox";

/**
 * What a teacher is told (NF-N-OBAV-WEB). Plain lines: no ranking, no colour, no claim about behaviour or time (PRODUCT §5).
 * A name follows only when the server returned one.
 */
export const teacherKindText = {
  submission_received: "Student je predao rad",
  revision_sent: "Stigla je dorada",
  mentorship_requested: "Novi zahtjev za mentorstvo",
} as const;

export const teacherLine = (kind: keyof typeof teacherKindText, studentName: string | null): string =>
  (studentName === null ? teacherKindText[kind] : `${teacherKindText[kind]}: ${studentName}`);

/** The settings of the muted kinds for a teacher: one switch per kind, on = the lines are shown. */
export const teacherSettings = {
  heading: "Obavijesti nastavniku",
  hint: "Isključena vrsta se više ne prikazuje u zvonu. Vrati se kad je ponovno uključite.",
  loading: "Učitavanje postavki obavijesti nastavniku",
  unavailable: "Postavke obavijesti nastavniku trenutačno nisu dostupne.",
  failed: "Promjena nije spremljena. Pokušajte ponovno.",
  kinds: {
    submission_received: "Predaje studenata",
    revision_sent: "Dorade studenata",
    mentorship_requested: "Zahtjevi za mentorstvo",
  },
} as const;

/**
 * Croatian text of the bell (WEB-1702, P-1/P-2 of NF-1, PD-9). Kept beside the
 * component: the catalogue sections are other lanes'. The contract's item has
 * no title of the assignment, so a line names only what happened.
 */
export const notificationKindText: Record<Exclude<AnyInboxKind, "notification_digest">, string> = {
  grade_published: "Ocjena je objavljena",
  grade_changed: "Ocjena je promijenjena",
  assignment_version: "Nova verzija zadatka",
  deadline_reminder: "Podsjetnik na rok zadatka",
  comment_posted: "Novi komentar uz rad",
  submission_recorded: "Predaja je zabilježena",
  course_handover: "Promjena na kolegiju",
  questionnaire_opened: "Otvoren je novi upitnik",
  mentorship_opened: "Nastavnik je otvorio mentorstvo",
  course_announcement: "Nova obavijest kolegija",
  retention_warning: "Rok čuvanja rada uskoro istječe",
  conversation_message: "Nova poruka u razgovoru",
  ...teacherKindText,
};

/** OC-28, OC-16: the grade lines in English; the rest of the bell is Croatian only. */
export const gradeTextEn = { grade_published: "A grade has been published", grade_changed: "A grade has been changed" } as const;

/** NF-S-ARHIVA-WEB: the retention warning with its day; the line leads to "Moja arhiva", where the work can be exported. */
export const retentionWarningLine = (day: string): string => `Rad se briše ${day} po roku čuvanja. Izvezite ga iz arhive.`;

/** A recorded submission whose latest state is a withdrawal: the line must not claim it is recorded. */
export const submissionWithdrawnText = "Predaja je povučena";

export const bellLabels: NotificationBellLabels = {
  button: "Obavijesti",
  buttonWithCount: (n) => `Obavijesti, nepročitanih: ${n}`,
  panel: "Popis obavijesti",
  empty: "Nema novih obavijesti. Ovdje će se prikazati nova verzija zadatka, podsjetnici na rok, komentari i potvrde predaje.",
  unavailable: "Obavijesti trenutačno nisu dostupne. To ne znači da ih nema.",
  unreadMark: "Novo",
  changed: (n) => (n === 0 ? "Nema nepročitanih obavijesti." : `Nepročitanih obavijesti: ${n}`),
  title: "Obavijesti",
  close: "Zatvori ploču",
  groups: { today: "Danas", yesterday: "Jučer", earlier: "Ranije" },
  filter: "Prikaz obavijesti",
  filterAll: "Sve",
  filterUnread: (n) => (n === 0 ? "Nepročitane" : `Nepročitane (${n})`),
  filterRead: "Pročitane",
  filterArchived: (n) => (n === 0 ? "Arhivirano" : `Arhivirano (${n})`),
  noneRead: "Nema pročitanih obavijesti.",
  noneArchived: "Nema arhiviranih obavijesti.",
  allRead: "Sve je pročitano.",
  markAll: "Označi sve pročitanim",
  markOne: (text) => `Označi pročitanom: ${text}`,
  loading: "Učitavanje obavijesti",
  settings: "Postavke obavijesti",
  kindFilter: "Vrsta obavijesti",
  kindAll: "Sve",
  kinds: { assignment: "Verzije", deadline: "Rokovi", comment: "Komentari", submission: "Predaje", course: "Kolegiji", questionnaire: "Upitnici", mentorship: "Mentorstvo", message: "Poruke" },
  count: (n) => (n % 10 === 1 && n % 100 !== 11 ? `${n} obavijest` : `${n} obavijesti`),
  showRest: (n) => `Prikaži još ${n}`,
  hideRest: "Sakrij",
  dueIn: (days) => (days === 0 ? "Rok je danas" : days === 1 ? "Još 1 dan" : `Još ${days} dana`),
  toastClose: "Zatvori",
  toastMany: (n) => (n % 10 === 1 && n % 100 !== 11 ? `${n} nova obavijest` : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? `${n} nove obavijesti` : `${n} novih obavijesti`),
  popOut: "Proširi na cijelu stranicu",
  popIn: "Vrati u bočnu ploču",
  more: (text) => `Mogućnosti: ${text}`,
  hideOne: "Arhiviraj",
  snooze: "Odgodi 1 h",
  markWord: "Pročitano",
  rowAction: (word, text) => `${word}: ${text}`,
  filterSnoozed: (n) => (n === 0 ? "Odgođeno" : `Odgođeno (${n})`),
  noneSnoozed: "Nema odgođenih obavijesti.",
  returnsAt: (time) => `Vraća se u ${time}`,
  snoozedSaid: (time) => `Obavijest je odgođena, vraća se u ${time}.`,
  readSaid: "Označeno kao pročitano.",
  returnedSaid: "Odgođena obavijest se vratila.",
  muteKind: {
    assignment: "Ne prikazuj verzije", deadline: "Ne prikazuj rokove", comment: "Ne prikazuj komentare",
    submission: "Ne prikazuj predaje", course: "Ne prikazuj kolegije", questionnaire: "Ne prikazuj upitnike", mentorship: "Ne prikazuj mentorstvo",
  },
  restore: "Vrati",
  hiddenCount: (n) => `Arhivirano: ${n}`,
  archived: "Premješteno u arhivu.",
  undo: "Poništi",
  messagesPlace: "Poruke",
};

/** P-2: with the assignment known, the line names it and its deadline; no pressure, no claim about behaviour. */
export const deadlineReminderLine = "Rok za zadatak {title}: {due}";

/** POST-WEB-SAZETAK: the summary and its lists. */
export const digestGroupText: Record<DigestGroup, string> = {
  rokovi: "Rokovi", komentari: "Komentari", predaje: "Predaje", poruke: "Poruke",
  mentorstvo: "Mentorstvo", ustanova: "Ustanova", sustav: "Sustav",
};

/** The whole summary as one sentence group, so a screen reader reads it as one: heading, day, then every group with something unread. */
export function digestLine(frequency: "daily" | "weekly", day: string, counts: readonly (readonly [DigestGroup, number])[]): string {
  const unread = counts.filter(([, count]) => count > 0).map(([group, count]) => `${digestGroupText[group]}: ${count}`);
  const head = `${frequency === "daily" ? "Dnevni" : "Tjedni"} sažetak od ${day}`;
  return unread.length === 0 ? `${head} Nema nepročitanih obavijesti.` : `${head} Nepročitano: ${unread.join(", ")}.`;
}

export const digestLinkText = (group: DigestGroup, count: number): string => `${digestGroupText[group]}: ${count}`;
export const digestLinksLabel = "Popisi iz sažetka";

export const digestSettingsText = {
  heading: "Sažetak obavijesti",
  hint: "Dnevni ili tjedni pregled broja nepročitanih obavijesti po skupinama.",
  frequency: "Učestalost sažetka",
  frequencies: { off: "Isključeno", daily: "Dnevno", weekly: "Tjedno" },
  hour: "Sat slanja sažetka",
  loading: "Postavke sažetka još nisu učitane.",
  signedOut: "Prijavite se ponovno kako biste promijenili postavku.",
  failed: "Promjena nije spremljena. Pokušajte ponovno.",
  refused: "Ova vrijednost nije prihvaćena.",
  saving: "Spremam postavku sažetka",
  saved: "Postavka sažetka je spremljena.",
} as const;
