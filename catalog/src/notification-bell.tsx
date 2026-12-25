import { Button, NotificationBell, type NotificationBellLabels, type NotificationEntry } from "@ductura/ui";
import { useState, type ReactNode } from "react";

import type { CatalogState } from "./coverage";

// The app's own texts (packages/app host/shell/notifications/text.ts), repeated here for the catalogue.
const LABELS: NotificationBellLabels = {
  button: "Obavijesti",
  buttonWithCount: (n) => `Obavijesti, nepročitanih: ${n}`,
  panel: "Popis obavijesti",
  empty: "Nema novih obavijesti.",
  unavailable: "Obavijesti trenutačno nisu dostupne.",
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
  toastMany: (n) => `${n} nove obavijesti`,
  popOut: "Proširi na cijelu stranicu",
  popIn: "Vrati u bočnu ploču",
  more: (text) => `Mogućnosti: ${text}`,
  hideOne: "Arhiviraj",
  muteKind: {
    assignment: "Ne prikazuj verzije", deadline: "Ne prikazuj rokove", comment: "Ne prikazuj komentare",
    submission: "Ne prikazuj predaje", course: "Ne prikazuj kolegije", questionnaire: "Ne prikazuj upitnike", mentorship: "Ne prikazuj mentorstvo",
  },
  restore: "Vrati",
  hiddenCount: (n) => `Arhivirano: ${n}`,
  archived: "Premješteno u arhivu.",
  undo: "Poništi",
};

// Invented entries only; the links lead nowhere outside the catalogue.
const ENTRIES: NotificationEntry[] = [
  { id: "n1", text: "Novi komentar na radu", when: "20. 11. 2026. 14:05", read: false, href: "#rad-ogledni-1", kind: "comment", at: "2026-11-20T13:05:00.000Z" },
  { id: "n2", text: "Nova verzija zadatka", when: "19. 11. 2026. 09:30", read: false, href: "#rad-ogledni-2", kind: "assignment", at: "2026-11-19T08:30:00.000Z" },
  { id: "n3", text: "Zabilježena predaja", when: "17. 11. 2026. 18:12", read: true, href: "#rad-ogledni-3", kind: "submission", at: "2026-11-17T17:12:00.000Z" },
];

// The list is a fixed popover: in the catalogue the bell stays closed so it covers no other entry,
// and a line under it says what the list shows once the bell is pressed.
const bell = (note: string, props: { entries?: NotificationEntry[]; unread?: number; status?: "ready" | "unavailable" } = {}) => (
  <div>
    <NotificationBell entries={props.entries ?? []} unread={props.unread ?? 0} status={props.status ?? "ready"}
      labels={LABELS} onOpenEntry={() => undefined} onMarkRead={() => undefined} onMarkAll={() => undefined}
      now={new Date("2026-11-20T15:00:00.000Z")} />
    <p>{note}</p>
  </div>
);

const ARRIVING: NotificationEntry[] = [
  { id: "n4", text: "Novi komentar uz rad", about: "Esej o oglednom gradu", when: "20. 11. 2026. 15:10", read: false, href: "/ogledni-rad", kind: "comment", at: "2026-11-20T14:10:00.000Z" },
  { id: "n5", text: "Nova verzija zadatka", when: "20. 11. 2026. 15:11", read: false, href: "/ogledni-zadatak", kind: "assignment", at: "2026-11-20T14:11:00.000Z" },
];

/** The short card shows only when a line arrives, so a button brings one; the second press joins them in one card. */
function Arriving() {
  const [came, setCame] = useState(0);
  return (
    <>
      {bell("Kratka kartica javlja novu obavijest i sama nestaje.", { entries: [...ARRIVING.slice(0, came), ...ENTRIES], unread: 2 + came })}
      <Button onClick={() => setCame((n) => (n + 1) % (ARRIVING.length + 1))}>Nova obavijest</Button>
    </>
  );
}

export const notificationBellEntries = {
  NotificationBell: {
    prazno: () => bell("Nema obavijesti."),
    učitavanje: () => bell("Prije prvog čitanja zvonce ne pokazuje broj."),
    greška: () => bell("Obavijesti trenutačno nisu dostupne.", { entries: ENTRIES, unread: 2, status: "unavailable" }),
    puno: () => <Arriving />,
    onemogućeno: () => bell("Obavijesti još nisu uključene.", { status: "unavailable" }),
  } satisfies Record<CatalogState, () => ReactNode>,
};
