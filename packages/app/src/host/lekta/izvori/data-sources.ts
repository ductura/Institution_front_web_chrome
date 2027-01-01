/**
 * TEH-254: Croatian public data sources a technical work may cite, with what their own pages say about reuse. Each entry
 * holds only what an official page states, the page itself and the day it was read; where nothing was found, it says so.
 * Links only: nothing is downloaded by Ductura.
 */
export type DataSource = {
  readonly id: "dgu" | "dhmz" | "dzs" | "hrvatske-vode";
  readonly name: string;
  readonly data: string;
  readonly licence: string;
  readonly attribution: string;
  readonly dating: string;
  readonly limits: string;
  /** The day the linked pages were read (ISO date). */
  readonly checked: string;
  readonly links: readonly { readonly label: string; readonly href: string }[];
};

export const DATA_SOURCES: readonly DataSource[] = [
  {
    id: "dgu",
    name: "Državna geodetska uprava (DGU)",
    data: "Prostorni podaci i karte.",
    licence: "Obrazac zahtjeva za ponovnu uporabu detaljne topografske karte navodi Otvorenu dozvolu (besplatna i trajna uporaba). Sadržaj mrežnih stranica DGU-a smije se prenositi uz navođenje izvora.",
    attribution: "Po Otvorenoj dozvoli: izjava o izvoru koju odredi tijelo, datum zadnje izmjene i poveznica na skup podataka (URI), ako je javno objavljen. Ako izjave nema: „Sadrži informacije tijela javne vlasti u skladu s Otvorenom dozvolom“, s poveznicom na dozvolu.",
    dating: "Uz izvor navedite datum zadnje izmjene podataka koje ste preuzeli.",
    limits: "Izmjene podataka treba označiti i ne smije se sugerirati da ih tijelo odobrava. Za druge skupove podataka provjerite uvjete uz sam skup.",
    checked: "2026-12-31",
    links: [
      { label: "Obrazac s Otvorenom dozvolom", href: "https://dgu.gov.hr/UserDocsImages/dokumenti/Pristup%20informacijama/Podnesi%20zahtjev/PODACI%20ZA%20PONOVNU%20UPORABU/OCR_ZAHTJEV%20-%20DETALJNA%20TOPOGRAFSKA%20KARTA.pdf" },
      { label: "Uvjeti korištenja stranica", href: "https://dgu.gov.hr/uvjeti-koristenja/76" },
    ],
  },
  {
    id: "dhmz",
    name: "Državni hidrometeorološki zavod (DHMZ)",
    data: "Meteorološki i hidrološki podaci.",
    licence: "Podaci objavljeni na mrežnim stranicama DHMZ-a slobodno su dostupni za ponovnu uporabu.",
    attribution: "Izvor: DHMZ",
    dating: "Uz izvor navedite razdoblje podataka i datum preuzimanja.",
    limits: "Hidrološka mrežna usluga nije službeni API za automatsko masovno preuzimanje, a dnevne nizove daje samo za zadnjih deset godina. Verificirani i povijesni podaci traže se zahtjevom.",
    checked: "2026-12-31",
    links: [{ label: "Uvjeti korištenja", href: "https://meteo.hr/o_nama.php?section=naslovnica&param=uvjeti" }],
  },
  {
    id: "dzs",
    name: "Državni zavod za statistiku (DZS)",
    data: "Statistički podaci i publikacije.",
    licence: "Svi skupovi podataka na mrežnim stranicama Zavoda dostupni su bez ograničenja i za slobodnu upotrebu uz Otvorenu dozvolu.",
    attribution: "Po Otvorenoj dozvoli: puni naziv Zavoda kao izvora (Državni zavod za statistiku), datum zadnje izmjene i poveznica na skup podataka (URI), ako je javno objavljen, te poveznica na dozvolu.",
    dating: "Uz izvor navedite datum zadnje izmjene skupa, godinu ili razdoblje na koje se podaci odnose i datum preuzimanja.",
    limits: "Publikacije se ne smiju umnožavati, ni djelomično, bez punog naziva Zavoda.",
    checked: "2026-12-31",
    links: [
      { label: "Uvjeti korištenja", href: "https://dzs.gov.hr/uvjeti-koristenja/76" },
      { label: "Otvoreni podaci", href: "https://dzs.gov.hr/o-zavodu/pravo-na-pristup-informacijama/otvoreni-podaci/1812" },
      { label: "Otvorena dozvola", href: "https://data.gov.hr/otvorena-dozvola" },
    ],
  },
  {
    id: "hrvatske-vode",
    name: "Hrvatske vode",
    data: "Karte opasnosti od poplava.",
    licence: "Licencija za ponovnu uporabu nije pronađena. Podaci se daju na zahtjev za pristup informacijama, bez naknade.",
    attribution: "Propisan tekst potpisa nije pronađen. Navedite Hrvatske vode, naziv karte i datum, a oblik potpisa zatražite u zahtjevu.",
    dating: "Uz izvor navedite datum ili plansko razdoblje karte.",
    limits: "Karte su izrađene za plan upravljanja rizicima od poplava i nisu pogodne za druge namjene; ne prikazuju sve scenarije, a rizik uporabe snosi korisnik.",
    checked: "2026-12-31",
    links: [
      { label: "Zapis u registru prostornih podataka", href: "https://registri.nipp.hr/izvori/169" },
      { label: "Pristup informacijama", href: "https://voda.hr/hr/pristup-informacijama" },
    ],
  },
];
