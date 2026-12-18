import type { GuideGroup } from "./guide";

/**
 * UPUTE-NASTAVNIK-ADMIN: the short help on citing and submitting, shared by the teacher's and the
 * administrator's guide. Every label in „…” is quoted from the catalogue of its page (guide.test.ts).
 */
export const citingAndSubmittingHr: GuideGroup = {
  id: "citiranje-predaja",
  title: "Citiranje i predaja",
  sections: [
    {
      id: "citiranje",
      title: "Citiranje",
      intro: "Stil citiranja određuje fakultet. Student ga ne bira, a uređivač mu pokazuje koji stil vrijedi za rad.",
      steps: [
        "Navode student slaže u svojim alatima, u „Generator citata”.",
        "Nastavnik stil ne mijenja ni po zadatku ni po radu.",
      ],
    },
    {
      id: "predaja",
      title: "Predaja i potvrda",
      intro: "Student predaje rad u koracima: predaja, izjava, pregled, slanje i potvrda. Nakon slanja dobiva potvrdu predaje.",
      steps: [
        "Nastavnik predani rad otvara u „Što je student predao”, s „Kod potvrde” i „Otisak predanog teksta”.",
        "Bilo tko s potvrdom može na stranici „Provjera potvrde” upisati „Broj potvrde” i odabrati „Provjeri potvrdu”.",
        "Ako se tekst slaže, provjera javlja: „Predani tekst nije mijenjan od predaje.”",
      ],
      links: [{ href: "/provjera", label: "Provjera potvrde" }],
    },
  ],
};
