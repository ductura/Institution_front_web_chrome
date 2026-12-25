import type { NotificationBellLabels } from "./index";

/** The bell's words for the tests. */
export const labels: NotificationBellLabels = {
  button: "Obavijesti", buttonWithCount: (n) => `Obavijesti, nepročitanih: ${n}`, panel: "Popis obavijesti",
  empty: "Nema obavijesti.", unavailable: "Obavijesti nisu dostupne.", unreadMark: "Novo", changed: (n) => `Nepročitanih obavijesti: ${n}`,
  title: "Obavijesti", close: "Zatvori ploču", groups: { today: "Danas", yesterday: "Jučer", earlier: "Ranije" },
  filter: "Prikaz obavijesti", filterAll: "Sve", filterUnread: (n) => `Nepročitane (${n})`, allRead: "Sve je pročitano.",
  markAll: "Označi sve pročitanim", markOne: (text) => `Označi pročitanom: ${text}`,
  loading: "Učitavanje obavijesti", settings: "Postavke obavijesti", kindFilter: "Vrsta obavijesti", kindAll: "Sve",
  kinds: { assignment: "Verzije", deadline: "Rokovi", comment: "Komentari", submission: "Predaje", course: "Kolegiji", questionnaire: "Upitnici", mentorship: "Mentorstvo", message: "Poruke" },
  count: (n) => `${n} obavijesti`, showRest: (n) => `Prikaži još ${n}`, hideRest: "Sakrij",
  dueIn: (days) => (days === 0 ? "Rok je danas" : `Još ${days} dana`), toastClose: "Zatvori",
  toastMany: (n) => `${n} nove obavijesti`,
  popOut: "Proširi na cijelu stranicu", popIn: "Vrati u bočnu ploču", more: (text) => `Mogućnosti: ${text}`, hideOne: "Sakrij ovu obavijest", snooze: "Odgodi 1 h",
  muteKind: {
    assignment: "Ne prikazuj verzije", deadline: "Ne prikazuj rokove", comment: "Ne prikazuj komentare",
    submission: "Ne prikazuj predaje", course: "Ne prikazuj kolegije", questionnaire: "Ne prikazuj upitnike", mentorship: "Ne prikazuj mentorstvo",
  },
  restore: "Ponovno prikaži", hiddenCount: (n) => `Skriveno: ${n}`,
  filterRead: "Pročitane", filterArchived: (n) => `Arhivirano (${n})`, noneRead: "Nema pročitanih obavijesti.", noneArchived: "Nema arhiviranih obavijesti.",
  archived: "Premješteno u arhivu.", undo: "Poništi",
};
