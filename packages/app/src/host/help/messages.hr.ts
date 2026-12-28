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
        "Nastavnik predani rad otvara u „Što je student predao”, s „Kod potvrde” i „Otisak predanog teksta”. „Kod potvrde” je kratki kod koji Ductura izdaje uz potpisanu potvrdu.",
        "Skenirajte QR kod za automatsku provjeru bez prijave. Za ručnu provjeru na stranici „Provjera potvrde” u polje „Kod potvrde ili broj potvrde” upišite kod i ostavite otisak prazan. Ako potvrda nema kod, upišite broj potvrde i otisak. Odaberite „Provjeri potvrdu”.",
        "Pri podudaranju vidjet ćete „Kod pripada potpisanoj potvrdi.” ili „Broj potvrde i uneseni otisak podudaraju se s potpisanom potvrdom.” Stranica ne čita vašu datoteku i ne utvrđuje autorstvo.",
      ],
      links: [{ href: "/provjera", label: "Provjera potvrde" }],
    },
  ],
};
