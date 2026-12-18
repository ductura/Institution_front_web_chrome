import { citingAndSubmittingHr } from "../../help/messages.hr";
import type { Guide } from "../../help/guide";

/**
 * UPUTE-NASTAVNIK-ADMIN: the administrator's guide, text only. It explains the pages an administrator has
 * today (import of lists, roles, limits and rules, export) and promises nothing else; every label in „…”
 * is quoted from the catalogue of its page and every link is a page the administrator may open.
 */
export const adminGuideHr: Guide = {
  title: "Upute za administratora",
  lead: "Kratke upute za administratora fakulteta: uvoz popisa, uloge, granice i izvoz. Stranica ne učitava nikakve podatke o vašim studentima.",
  groups: [
    {
      id: "uvoz",
      title: "Uvoz popisa",
      sections: [
        {
          id: "isvu",
          title: "Popis studenata iz ISVU-a",
          intro: "„Povezivanje s ISVU-om (probni izvor)” upisuje studente u kolegij. To je probni izvor s oglednim podacima, nije povezan sa stvarnim ISVU-om.",
          steps: [
            "Odaberite kolegij u Ducturi i kolegij probnog izvora, pa „Pregledaj popis”.",
            "Provjerite popis i upis potvrdite s „Potvrdi upis”.",
          ],
          links: [{ href: "/ustanova/isvu", label: "Povezivanje s ISVU-om (probni izvor)" }],
        },
        {
          id: "csv",
          title: "Popis iz CSV-a",
          intro: "„Uvoz popisa iz CSV-a” prima izvoz iz Merlina ili ISVU-a, najviše 1000 redaka.",
          steps: [
            "Odaberite vrstu izvoza, „Merlin” ili „ISVU”, pa „Pregledaj CSV”.",
            "Preglednik iz datoteke uzima samo stupce s oznakom AAI@EduHr, imenom i prezimenom i šalje samo njih; ostali stupci, npr. JMBAG ili e-pošta, ostaju na vašem računalu.",
            "Student se može upisati tek kad se jednom prijavio kroz AAI@EduHr. Do tada se upisuje kodom kolegija.",
            "Uvoz upisuje samo studente; nastavnici se ne uvoze.",
          ],
        },
      ],
    },
    {
      id: "uloge",
      title: "Uloge i kolegiji",
      sections: [
        {
          id: "nastavnici",
          title: "Uloga nastavnika",
          intro: "Prijava kroz AAI@EduHr osobu samo stavlja na popis. Ulogu nastavnika potvrđujete vi, na „Korisnici i uloge”.",
          steps: [
            "U „Čekaju potvrdu uloge” odaberite „Potvrdi ulogu”; u „Potvrđeni nastavnici” ulogu možete opozvati s „Opozovi ulogu”.",
            "Kad opozovete ulogu, kolegiji i zadaci ostaju; stranica pokazuje što još treba dodijeliti drugom nastavniku.",
            "Uloga sama ne otvara nijedan rad. Nastavnik vidi predaje samo svojih zadataka, a mentor samo radove koje vodi.",
          ],
          links: [{ href: "/ustanova/korisnici", label: "Korisnici i uloge" }],
        },
        {
          id: "kolegiji",
          title: "Kolegiji i grupe",
          intro: "Kolegije izrađujete vi i dodjeljujete ih nositelju.",
          steps: [
            "„Novi kolegij” izrađuje kolegij, a pri izradi birate i pravilo kolegija o AI pomoći.",
            "„Izradi grupu” i „Dodijeli nastavnika” uređuju grupe kolegija.",
            "Studenta iz kolegija uklanja nastavnik kolegija, ne administrator.",
            "Koliko studenata i pregleda čeka svakog mentora vidite na „Opterećenje mentora”, samo za čitanje.",
          ],
          links: [
            { href: "/ustanova/kolegiji", label: "Kolegiji" },
            { href: "/ustanova/opterecenje-mentora", label: "Opterećenje mentora" },
          ],
        },
      ],
    },
    {
      id: "granice",
      title: "Granice i pravila",
      sections: [
        {
          id: "pragovi",
          title: "Pragovi po vrsti podrijetla",
          intro: "Za svaku vrstu podrijetla teksta možete postaviti postotak od 0 do 100. Postotak se računa iz zapisa nastanka teksta u Ducturi; Ductura ne prepoznaje AI tekst.",
          steps: [
            "Vrsta praga je „Strogi” ili „Blagi”; prag spremate sa „Spremi”, a uklanjate s „Ukloni prag”.",
            "Prag nije ocjena studenta i ne sprječava predaju.",
          ],
          links: [{ href: "/ustanova/pragovi-podrijetla", label: "Pragovi po vrsti podrijetla" }],
        },
        {
          id: "cuvanje",
          title: "Čuvanje podataka",
          intro: "Klase podataka i rokovi čuvanja su samo za čitanje.",
          steps: [
            "Pravno zadržavanje postavljate s „Postavi zadržavanje”, a skidate sa „Skini zadržavanje”.",
            "Zadržavanje koje ste sami postavili ne možete sami skinuti; skida ga drugi administrator ili mrežni inženjer.",
          ],
          links: [{ href: "/ustanova/cuvanje-podataka", label: "Čuvanje podataka" }],
        },
        {
          id: "pravila",
          title: "Pravila i postavke fakulteta",
          intro: "Pravila fakulteta i postavke fakulteta ovdje se samo čitaju.",
          steps: [
            "Jedina postavka koju mijenjate je suglasnost mentora za završne radove: „Zahtijevaj suglasnost” ili „Ne zahtijevaj suglasnost”.",
            "Postavka Asistenta na fakultetu prikazuje se samo za čitanje.",
          ],
          links: [
            { href: "/ustanova/pravila-fakulteta", label: "Pravila fakulteta" },
            { href: "/ustanova/postavke-fakulteta", label: "Postavke fakulteta" },
          ],
        },
      ],
    },
    {
      id: "izvoz",
      title: "Izvoz",
      sections: [
        {
          id: "podaci-studenta",
          title: "Izvoz podataka studenta",
          intro: "Oba koraka su na istoj stranici, „Izvoz podataka studenta”: zahtjev šalje referada, a izvoz pokreće administrator ustanove.",
          steps: [
            "Referada uživo provjeri identitet studenta, pa u dijelu „Zahtjev za izvoz podataka studenta” ispuni zahtjev i odabere „Pošalji zahtjev”.",
            "Vi, kao administrator, u dijelu „Zahtjevi za izvoz podataka” kod zahtjeva odaberete „Pokreni izvoz” i upišete „Urudžbeni broj”.",
            "Student preuzima svoje podatke jednokratnom poveznicom, bez vašeg daljnjeg koraka; zahtjev prolazi stanja od „Čeka odobrenje” do „Preuzet” ili „Istekao”.",
          ],
          links: [{ href: "/ustanova/izvoz-podataka", label: "Izvoz podataka studenta" }],
        },
        {
          id: "dekanat",
          title: "Izvješće za dekanat",
          intro: "Zbirno izvješće o završnim radovima preuzimate gumbom „Preuzmi CSV”.",
          steps: ["Ocjene u ISVU izvozi nastavnik kolegija, ne administrator."],
          links: [{ href: "/ustanova/izvjesce-za-dekanat", label: "Izvješće za dekanat" }],
        },
      ],
    },
    citingAndSubmittingHr,
  ],
};
