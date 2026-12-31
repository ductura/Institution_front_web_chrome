// ED-POB-156: the items of the reporting checklists medical works are written against, in the official order and
// numbering (CONSORT 2025, PRISMA 2020, STROBE, CARE). Each line is a short Croatian name of the item's topic,
// not the official wording: the student reads the full text in the checklist itself.
export type ListKey = "consort" | "prisma" | "strobe" | "care";

export const LISTS: Readonly<Record<ListKey, { readonly name: string; readonly forWhat: string; readonly items: readonly string[] }>> = {
  consort: {
    name: "CONSORT 2025", forWhat: "randomizirana ispitivanja", items: [
      "Naslov i sažetak", "Registracija ispitivanja", "Protokol i plan statističke analize", "Dostupnost podataka", "Financiranje i sukob interesa",
      "Uvod i obrazloženje", "Ciljevi", "Uključenost pacijenata i javnosti", "Ustroj ispitivanja", "Izmjene protokola",
      "Mjesto provođenja", "Kriteriji uključivanja", "Intervencija i usporedna skupina", "Ishodi", "Štetni događaji: definicija i praćenje",
      "Veličina uzorka", "Slijed randomizacije", "Skrivanje rasporeda", "Provedba randomizacije", "Zasljepljivanje",
      "Statističke metode", "Tijek sudionika", "Razdoblje uključivanja i praćenja", "Kako je intervencija provedena", "Početna obilježja skupina",
      "Ishodi i procjene učinka", "Zabilježeni štetni događaji", "Dodatne analize", "Tumačenje", "Ograničenja",
    ],
  },
  prisma: {
    name: "PRISMA 2020", forWhat: "sustavni pregledi i metaanalize", items: [
      "Naslov", "Sažetak", "Obrazloženje", "Ciljevi", "Kriteriji uključivanja", "Izvori podataka", "Strategija pretraživanja",
      "Odabir studija", "Prikupljanje podataka", "Podaci koji se prikupljaju", "Procjena rizika pristranosti", "Mjere učinka",
      "Metode sinteze", "Pristranost objavljivanja: metode", "Sigurnost dokaza: metode", "Rezultati odabira studija", "Obilježja studija",
      "Rizik pristranosti u studijama", "Rezultati pojedinih studija", "Rezultati sinteze", "Pristranost objavljivanja: rezultati",
      "Sigurnost dokaza: rezultati", "Rasprava", "Registracija i protokol", "Potpora", "Sukob interesa", "Dostupnost podataka i materijala",
    ],
  },
  strobe: {
    name: "STROBE", forWhat: "opažajne studije", items: [
      "Naslov i sažetak", "Uvod i obrazloženje", "Ciljevi", "Ustroj studije", "Okruženje", "Sudionici", "Varijable", "Izvori podataka i mjerenje",
      "Pristranost", "Veličina uzorka", "Kvantitativne varijable", "Statističke metode", "Broj sudionika", "Opisni podaci", "Podaci o ishodima",
      "Glavni rezultati", "Ostale analize", "Ključni rezultati", "Ograničenja", "Tumačenje", "Mogućnost poopćavanja", "Financiranje",
    ],
  },
  care: {
    name: "CARE", forWhat: "prikazi slučaja", items: [
      "Naslov", "Ključne riječi", "Sažetak", "Uvod", "Podaci o pacijentu", "Klinički nalazi", "Vremenski slijed", "Dijagnostička obrada",
      "Liječenje", "Praćenje i ishodi", "Rasprava", "Pacijentov pogled", "Informirani pristanak",
    ],
  },
};

export const LIST_KEYS = Object.keys(LISTS) as readonly ListKey[];
