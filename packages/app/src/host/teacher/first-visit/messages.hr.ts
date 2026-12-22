import type { TourStep, TourText } from "../../shared/tour/Tour";

/**
 * ZAJ-2: the first-visit tour of the teacher and of the administrator, words only. It lights the places of the
 * rail that each role has today and promises nothing else; the labels in „…” are the rail's own.
 */
export const firstVisitText: {
  readonly text: TourText;
  readonly teacher: readonly TourStep[];
  readonly admin: readonly TourStep[];
} = {
  text: { label: "Kako se snaći", step: "Korak {n} od {total}", skip: "Preskoči", back: "Natrag", next: "Dalje", done: "Završi" },
  teacher: [
    { title: "Moji kolegiji", body: "Ovdje su kolegiji koje vodite. Iz njih izrađujete zadatke i otvarate popis studenata." },
    { title: "Brz put", body: "Prečac do poslova koje nastavnik najčešće radi." },
    { title: "Radovi uz mentora", body: "Radovi studenata kojima ste mentor, s pregledom i povratnom informacijom." },
    { title: "Zbirni pregled", body: "Stanje zadataka i predaja na jednom mjestu." },
    { title: "Kalendar", body: "Rokovi, etape i konzultacije po tjednima i kao popis." },
    { title: "Obavijesti", body: "Zvono u bočnoj traci javlja novosti i podsjeća na rokove." },
  ],
  admin: [
    { title: "Pregled ustanove", body: "Početna stranica administratora: stanje Vaše ustanove na jednom mjestu." },
    { title: "Korisnici", body: "Ovdje potvrđujete i opozivate ulogu nastavnika." },
    { title: "Kolegiji", body: "Kolegiji, timovi i grupe po akademskim godinama, samo za čitanje." },
    { title: "Pravila fakulteta", body: "Verzije pravila fakulteta, samo za čitanje." },
    { title: "Obavijesti", body: "Zvono u bočnoj traci javlja novosti." },
    { title: "Ostalo", body: "Pod „Ostalo” su dnevnik radnji, prijave problema, znak ustanove i ostali alati." },
  ],
};
