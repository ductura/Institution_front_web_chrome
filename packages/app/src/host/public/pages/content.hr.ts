// The public pages of the address map (D-318, DAN-1574): /preuzimanja, /pomoc, /kontakt, /uvjeti-koristenja
// and /privatnost, and /impresum (PRAVO-IMPRESUM). The text follows docs/koncepti/javne/*.html; nothing is
// invented, and what is not yet decided is left out rather than shown as a working note.

import { imprintRows } from "./imprint";

/** Inline content: plain text, bold text, or a link ("external" opens the browser's own tab). */
export type Rich = string | readonly (string | { readonly b: string } | { readonly href: string; readonly label: string })[];

export type Block =
  | { readonly kind: "p"; readonly text: Rich }
  | { readonly kind: "list"; readonly items: readonly Rich[] }
  | { readonly kind: "terms"; readonly rows: readonly { readonly term: string; readonly text: Rich }[] }
  | { readonly kind: "faq"; readonly items: readonly { readonly question: string; readonly answer: Rich }[] };

export type Section = { readonly id: string; readonly title: string; readonly blocks: readonly Block[] };

export type InfoPageContent = {
  /** The route, as in PAGES (an edge address, outside the app's base). */
  readonly path: string;
  /** The page title and, with the lead, what the first screen says. */
  readonly title: string;
  /** The small label above the heading, naming the page. */
  readonly eyebrow: string;
  readonly heading: readonly [string, string];
  readonly lead: string;
  readonly sections: readonly Section[];
};

const AAI_HELP = { href: "https://www.aaiedu.hr/kontakt", label: "Službena pomoć AAI@EduHr" } as const;

const DUCTURA_CONTACT = { href: "mailto:kontakt@ductura.org", label: "kontakt@ductura.org" } as const;
// PRAVO-KONTAKT: the addresses SECURITY.md already publishes for security reports and personal data requests.
const SECURITY_CONTACT = { href: "mailto:sigurnost@ductura.org", label: "sigurnost@ductura.org" } as const;
const PRIVACY_CONTACT = { href: "mailto:privatnost@ductura.org", label: "privatnost@ductura.org" } as const;

export const DOWNLOADS_PATH = "/preuzimanja";
export const HELP_PATH = "/pomoc";
export const CONTACT_PATH = "/kontakt";
export const TERMS_PATH = "/uvjeti-koristenja";
export const PRIVACY_PATH = "/privatnost";
export const IMPRINT_PATH = "/impresum";

/** The two anchors the home page's Windows and macOS buttons lead to. */
export const DOWNLOAD_SECTIONS = { windows: "windows", macos: "macos" } as const;

export const downloadsPage: InfoPageContent = {
  path: DOWNLOADS_PATH,
  title: "Ductura za računalo",
  eyebrow: "Preuzimanja",
  heading: ["Ductura za računalo", "stiže uskoro."],
  lead: "Ducturu možete koristiti u pregledniku bez instalacije. Izdanja za Windows i macOS u pripremi su.",
  sections: [
    {
      id: DOWNLOAD_SECTIONS.windows,
      title: "Windows",
      blocks: [{ kind: "p", text: "Izdanje je u pripremi." }],
    },
    {
      id: DOWNLOAD_SECTIONS.macos,
      title: "macOS",
      blocks: [{ kind: "p", text: "Izdanje je u pripremi." }],
    },
    {
      id: "preglednik",
      title: "Rad u pregledniku",
      blocks: [{ kind: "p", text: "Ako vam je ustanova omogućila pristup, prijavite se računom AAI@EduHr." }],
    },
  ],
};

export const helpPage: InfoPageContent = {
  path: HELP_PATH,
  title: "Pomoć",
  eyebrow: "Pomoć",
  heading: ["Kako vam", "možemo pomoći?"],
  lead: "Pomoć za prijavu, pisanje, predaju rada i mentorstvo u Ducturi.",
  sections: [
    {
      id: "prijava",
      title: "Prijava",
      blocks: [
        {
          kind: "faq",
          items: [
            { question: "Kojim se računom prijavljujem?", answer: "Studenti i nastavnici prijavljuju se računom AAI@EduHr koji im je dodijelila matična ustanova. Pristup prostoru Ducture ovisi o vašoj ustanovi i dodijeljenoj ulozi." },
            { question: "Gdje upisujem lozinku?", answer: "Lozinku upisujete na stranici AAI@EduHr." },
            { question: "Ne sjećam se korisničke oznake ili lozinke.", answer: ["Obratite se administratoru elektroničkog imenika matične ustanove. ", AAI_HELP] },
            { question: "Prijava je uspjela, ali nemam pristup.", answer: "Javite se koordinatoru na svojoj ustanovi. Ulogu nastavnika potvrđuje administrator fakulteta." },
          ],
        },
      ],
    },
    {
      id: "prvi-dolazak",
      title: "Prvi dolazak",
      blocks: [
        {
          kind: "faq",
          items: [
            { question: "Gdje upisujem kod koji sam dobio od nastavnika?", answer: "Nakon prijave otvorite Upis u kolegij i unesite kod. Ako kod više ne vrijedi ili ne vidite očekivani zadatak, javite se nastavniku." },
            { question: "Što se otvori nakon prijave?", answer: "Vaš prostor, prema dodijeljenoj ulozi." },
            { question: "Što trebam pročitati prije pisanja?", answer: "Otvorite obavijest zadatka. U njoj su upute, rok i pravila te opis podataka koji se bilježe i kojima nastavnik može pristupiti." },
          ],
        },
      ],
    },
    {
      id: "rad",
      title: "Studenti",
      blocks: [
        {
          kind: "faq",
          items: [
            { question: "Što ako veza pukne tijekom pisanja?", answer: "Ostanite u otvorenom uređivaču i provjerite oznaku spremanja. Kad se veza vrati, pričekajte potvrdu da je tekst spremljen na poslužitelju. Za predaju treba veza s poslužiteljem." },
            { question: "Što ako uređivač kaže „Nije spremljeno na uređaju”?", answer: "Ostavite karticu otvorenu. Ako se prikaže Izvezi tekst, spremite kopiju i potom opišite poteškoću službi za podršku." },
            { question: "Kako znam je li rad predan?", answer: "Otvorite Potvrda predaje. Ako ishod još nije poznat, odaberite Provjeri stanje predaje prije novog pokušaja. Predaje se verzija potvrđena na poslužitelju." },
            { question: "Što ako je rok prošao?", answer: "Otvorite zadatak i provjerite prikaz roka. Ako je predaja zatvorena ili trebate produljenje, obratite se nastavniku." },
            { question: "Kako znam koja je pomoć dopuštena?", answer: "Pravila zadatka navode dopuštenu pomoć i traži li se izjava pri predaji." },
            { question: "Tvrdi li Ductura tko je napisao rad?", answer: "Ne. Ductura prikazuje što je opaženo u uređivaču. Sesije, pauze, brzina i ritam pisanja samo opisuju kako je rad nastajao. Zaključak donosi čovjek." },
            { question: "Treba li instalirati aplikaciju?", answer: ["Ne. Ductura radi u pregledniku. Aplikacija za računalo je izbor, ne uvjet, i ", { href: DOWNLOADS_PATH, label: "stiže uskoro" }, "."] },
          ],
        },
      ],
    },
    {
      id: "nastavnici",
      title: "Nastavnici i mentori",
      blocks: [
        {
          kind: "faq",
          items: [
            { question: "Kako studenti dobivaju pristup zadatku?", answer: "U prostoru Moji kolegiji objavite zadatak i studentima dostavite važeći kod za upis u kolegij." },
            { question: "Koje radove mogu otvoriti?", answer: "Radove zadataka koje vodite i radove za koje ste ovlašteni mentor. Opseg prikaza ovisi o odnosu prema radu i pravilima zadatka." },
            { question: "Kako dajem povratnu informaciju?", answer: "Otvorite rad iz zadatka ili iz prostora Radovi uz mentora. U dostupnom prikazu pročitajte rad i ostavite komentar." },
          ],
        },
      ],
    },
    {
      id: "kome",
      title: "Kome se javiti",
      blocks: [
        { kind: "p", text: ["Nakon prijave, u aplikaciji je obrazac ", { b: "Prijavi problem" }, ". Obrazac ne traži ime ni broj indeksa, a sadržaj vašeg rada se ne šalje."] },
        {
          kind: "terms",
          rows: [
            { term: "Ductura ne radi kako treba", text: "Odgovara održavatelj Ducture." },
            { term: "Ne mogu se prijaviti sustavom AAI@EduHr", text: "Odgovara AAI administrator fakulteta." },
            { term: "Pitanje o uputama ili roku", text: "Odgovara koordinator pilota." },
            { term: "Prepreka u pristupačnosti", text: ["Kontakt za prijavu prepreke potražite u izjavi. ", { href: "/pristupacnost", label: "Izjava o pristupačnosti" }] },
          ],
        },
        { kind: "p", text: ["Ostali kontakti su na stranici ", { href: CONTACT_PATH, label: "Kontakt" }, "."] },
      ],
    },
  ],
};

export const contactPage: InfoPageContent = {
  path: CONTACT_PATH,
  title: "Kontakt",
  eyebrow: "Kontakt",
  heading: ["Pravo pitanje,", "pravoj osobi."],
  lead: "Za većinu pitanja najbrže odgovara netko na vašoj ustanovi. Ovdje piše tko je za što zadužen.",
  sections: [
    {
      id: "studenti",
      title: "Studenti i nastavnici",
      blocks: [
        {
          kind: "terms",
          rows: [
            { term: "Ductura ne radi kako treba", text: ["Održavatelj Ducture, kroz obrazac ", { b: "Prijavi problem" }, " u aplikaciji."] },
            { term: "Prijava sustavom AAI@EduHr", text: ["AAI administrator fakulteta. ", AAI_HELP] },
            { term: "Upute ili rok zadatka", text: "Nastavnik ili mentor zadužen za vaš rad." },
            { term: "Uloga ili pristup", text: "Koordinator na vašoj ustanovi. Ulogu nastavnika potvrđuje administrator fakulteta." },
            { term: "Vaši podaci i prava", text: ["Referada vašeg fakulteta. Više na stranici ", { href: PRIVACY_PATH, label: "Privatnost" }, "."] },
          ],
        },
      ],
    },
    {
      id: "ustanove",
      title: "Ustanove",
      blocks: [
        { kind: "p", text: ["Za uvođenje Ducture na ustanovi javite se na ", DUCTURA_CONTACT, ". U upitu navedite naziv ustanove, želite li Ducturu koristiti za kolegij ili mentorstvo te službeni kontakt za odgovor."] },
      ],
    },
    {
      // PRAVO-KONTAKT: the contact point and the security report address; the addresses are those of SECURITY.md.
      id: "prijave",
      title: "Prijave i službeni kontakt",
      blocks: [
        {
          kind: "terms",
          rows: [
            {
              term: "Sigurnosni propust",
              text: ["Pišite na ", SECURITY_CONTACT, ". Navedite što ste uočili i korake za ponavljanje. Pojedinosti ne objavljujte javno i ne šaljite stvarne osobne podatke ni radove."],
            },
            { term: "Zaštita osobnih podataka", text: ["Zahtjeve o vašim podacima šaljite na ", PRIVACY_CONTACT, ". Više na stranici ", { href: PRIVACY_PATH, label: "Privatnost" }, "."] },
            { term: "Kontaktna točka za tijela i korisnike", text: ["Službena pitanja korisnika i nadležnih tijela primamo na ", DUCTURA_CONTACT, ", na hrvatskom ili engleskom jeziku."] },
          ],
        },
      ],
    },
  ],
};

export const termsPage: InfoPageContent = {
  path: TERMS_PATH,
  title: "Uvjeti korištenja",
  eyebrow: "Uvjeti korištenja",
  heading: ["Pravila su kratka.", "Rad ostaje vaš."],
  lead: "Ductura je alat za pisanje i predaju studentskih radova koji bilježi nastanak rada. Pristup imaju samo korisnici ustanove koja je uvela Ducturu.",
  sections: [
    {
      id: "prijava-i-racun",
      title: "Prijava i račun",
      blocks: [
        {
          kind: "list",
          items: [
            "Studenti i djelatnici ustanove prijavljuju se isključivo sustavom AAI@EduHr. Ductura im ne izdaje zasebne lozinke.",
            "Za radnje pod svojim računom odgovarate vi.",
          ],
        },
      ],
    },
    {
      id: "pravila-koristenja",
      title: "Pravila korištenja",
      blocks: [
        {
          kind: "list",
          items: [
            "Predajete samo vlastiti rad, uz izjavu o pomoći AI-ja ondje gdje je pravila fakulteta traže.",
            "Nije dopušteno pristupati tuđim radovima, zaobilaziti zaštitu, opterećivati sustav ni unositi podatke trećih osoba bez osnove.",
            "Rokove, dopuštenu pomoć i jezik rada određuje ustanova. Ductura ih samo provodi.",
          ],
        },
      ],
    },
    {
      id: "sto-ductura-ne-tvrdi",
      title: "Što Ductura ne tvrdi",
      blocks: [{ kind: "p", text: "Ductura prikazuje što je opaženo u uređivaču. Sesije, pauze, brzina i ritam pisanja samo opisuju kako je rad nastajao. Ništa od toga ne blokira predaju i ne ulazi u ocjenu. Odluku donose nastavnik i ustanova, ne sustav." }],
    },
    {
      id: "sadrzaj-i-prava",
      title: "Sadržaj i prava",
      blocks: [
        { kind: "p", text: "Autorska prava na rad ostaju kod autora." },
      ],
    },
    {
      id: "rad-bez-mreze",
      title: "Rad bez mreže",
      blocks: [
        { kind: "p", text: "Možete pisati i bez veze, a tekst se sprema na uređaju. Za predaju je potrebna veza s poslužiteljem." },
      ],
    },
    {
      id: "ai-pomocnik",
      title: "AI pomoćnik",
      blocks: [{ kind: "p", text: "Pomoćnik se može koristiti samo ako ga zadatak dopušta." }],
    },
    {
      id: "izmjene-uvjeta",
      title: "Izmjene uvjeta",
      blocks: [{ kind: "p", text: "Svaka objavljena inačica uvjeta trajno se bilježi, kao i vaš pristanak uz nju." }],
    },
  ],
};

export const privacyPage: InfoPageContent = {
  path: PRIVACY_PATH,
  title: "Privatnost",
  eyebrow: "Privatnost",
  heading: ["Svjetlo pada", "samo na list."],
  lead: "Ductura bilježi samo ono što se događa u njezinom uređivaču. Sve izvan crte ostaje u mraku i ostaje vaše: druge kartice, glazba, poruke, kamera i mikrofon.",
  sections: [
    {
      id: "biljezi",
      title: "Što se bilježi, a što ne",
      blocks: [
        {
          kind: "terms",
          rows: [
            { term: "Samo unutar crte", text: "Kada ste pisali, kako je tekst rastao i što je zalijepljeno. Ništa izvan uređivača." },
            { term: "Ostalo je vaše", text: "Kamera, mikrofon, zaslon, druge kartice, glazba i poruke. Ništa od toga ne vidimo." },
            { term: "Tipke", text: "Bilježe se promjene teksta, ne pritisci tipki. Ne bilježi se koja je tipka pritisnuta ni koliko je držana." },
          ],
        },
      ],
    },
    {
      id: "tko-vidi",
      title: "Tko vidi vaš rad",
      blocks: [
        { kind: "p", text: [{ b: "Vidite što i nastavnik." }, " Rad i njegovu reprodukciju vidite kao i nastavnik, a svako otvaranje rada upisuje se u dnevnik pristupa koji vidite. Privatne bilješke nastavnika nisu dio tog prikaza."] },
        { kind: "p", text: "Nastavnik zadatka, mentor i administrator ustanove vide samo ono što im odnos prema radu dopušta." },
        { kind: "p", text: "Ductura prikazuje što je opaženo u uređivaču. Sesije, pauze, brzina i ritam pisanja samo opisuju kako je rad nastajao. Zaključak donosi čovjek." },
      ],
    },
    {
      id: "podaci",
      title: "Koje podatke obrađujemo",
      blocks: [
        {
          kind: "terms",
          rows: [
            { term: "Prijava", text: "Identifikator iz AAI@EduHr, oznaka ustanove, ime i prezime. E-pošta i OIB se ne preuzimaju." },
            { term: "Nastava", text: "Kolegiji, uloge, mentorstva, zadaci i pravila fakulteta." },
            { term: "Vaš rad", text: "Tekst rada, njegove inačice i zapis nastanka unutar uređivača." },
            { term: "Predaja", text: "Predani rad, potvrda predaje i komentari nastavnika." },
            { term: "Zapis pristupa", text: "Tko je i kada čitao vaš rad." },
            { term: "Prijava problema", text: "Opis problema i osnovni tehnički podaci, bez teksta rada." },
          ],
        },
        { kind: "p", text: "Ductura ne koristi podatke za oglašavanje i ne prodaje ih." },
      ],
    },
    {
      id: "cuvanje",
      title: "Koliko se čuva",
      blocks: [
        {
          kind: "terms",
          rows: [
            { term: "Sesija prijave", text: "30 dana nakon kraja." },
            { term: "Poveznica za izvoz vaših podataka", text: "24 sata, i vrijedi samo jednom." },
          ],
        },
      ],
    },
    {
      id: "prava",
      title: "Vaša prava",
      blocks: [
        { kind: "p", text: "Imate pravo na pristup, ispravak, brisanje, ograničenje obrade, prigovor i prenosivost podataka." },
        {
          kind: "list",
          items: [
            [{ b: "Uvid i izvoz." }, " Nakon prijave, u aplikaciji možete zatražiti izvoz svojih podataka."],
            [{ b: "Ispravak i brisanje." }, " Zahtjev šaljete referadi svog fakulteta."],
            [{ b: "Pritužba." }, " Možete je podnijeti Agenciji za zaštitu osobnih podataka (AZOP)."],
          ],
        },
      ],
    },
  ],
};

/** PRAVO-IMPRESUM: who provides Ductura. The values come from imprint.ts, which the owner fills in. */
export const imprintPage: InfoPageContent = {
  path: IMPRINT_PATH,
  title: "Impresum",
  eyebrow: "Impresum",
  heading: ["Tko stoji", "iza Ducture."],
  lead: "Podaci o tvrtki koja pruža Ducturu, kako ih traže propisi o trgovačkim društvima i elektroničkoj trgovini.",
  sections: [
    {
      id: "tvrtka",
      title: "Podaci o tvrtki",
      blocks: [{ kind: "terms", rows: imprintRows() }],
    },
    {
      id: "kontakt",
      title: "Kontakt",
      blocks: [
        { kind: "p", text: ["Opća pitanja: ", DUCTURA_CONTACT, ". Ostali kontakti su na stranici ", { href: CONTACT_PATH, label: "Kontakt" }, "."] },
      ],
    },
  ],
};

export const INFO_PAGES = [downloadsPage, helpPage, contactPage, termsPage, privacyPage, imprintPage] as const;

/** The footer of every page: the same links as the home page's footer, in the same order. */
export const FOOTER_LINKS: readonly { readonly href: string; readonly label: string }[] = [
  { href: HELP_PATH, label: "Pomoć" },
  { href: CONTACT_PATH, label: "Kontakt" },
  { href: PRIVACY_PATH, label: "Privatnost" },
  { href: TERMS_PATH, label: "Uvjeti korištenja" },
  { href: "/pristupacnost", label: "Pristupačnost" },
  { href: "/stanje", label: "Stanje sustava" },
  { href: IMPRINT_PATH, label: "Impresum" },
];

export const infoText = {
  skip: "Preskoči na sadržaj",
  contents: "Sadržaj stranice",
  footer: "Podnožje",
  otherPages: "Ostale stranice",
  continueInBrowser: "Nastavite u pregledniku",
  signInNote: "Prijava je ista kao u aplikaciji: računom AAI@EduHr.",
};
