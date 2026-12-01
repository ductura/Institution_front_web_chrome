// The five public pages of the address map (D-318, DAN-1574): /preuzimanja, /pomoc, /kontakt, /uvjeti-koristenja
// and /privatnost. The text follows docs/koncepti/javne/*.html; nothing is invented, and what the owner or the
// lawyer has not yet decided is a "waiting" block that says so (the concepts' `.ceka`).

/** Inline content: plain text, bold text, or a link ("external" opens the browser's own tab). */
export type Rich = string | readonly (string | { readonly b: string } | { readonly href: string; readonly label: string })[];

export type Block =
  | { readonly kind: "p"; readonly text: Rich }
  | { readonly kind: "list"; readonly items: readonly Rich[] }
  | { readonly kind: "terms"; readonly rows: readonly { readonly term: string; readonly text: Rich }[] }
  | { readonly kind: "faq"; readonly items: readonly { readonly question: string; readonly answer: Rich }[] }
  | { readonly kind: "waiting"; readonly label: string; readonly text: string };

export type Section = { readonly id: string; readonly title: string; readonly blocks: readonly Block[] };

export type InfoPageContent = {
  /** The route, as in PAGES (an edge address, outside the app's base). */
  readonly path: string;
  /** The page title and, with the lead, what the first screen says. */
  readonly title: string;
  readonly eyebrow: string;
  readonly heading: readonly [string, string];
  readonly lead: string;
  readonly draft?: string;
  readonly sections: readonly Section[];
};

const AAI_HELP = { href: "https://www.aaiedu.hr/kontakt", label: "Službena pomoć AAI@EduHr" } as const;

export const DOWNLOADS_PATH = "/preuzimanja";
export const HELP_PATH = "/pomoc";
export const CONTACT_PATH = "/kontakt";
export const TERMS_PATH = "/uvjeti-koristenja";
export const PRIVACY_PATH = "/privatnost";

/** The two anchors the home page's Windows and macOS buttons lead to. */
export const DOWNLOAD_SECTIONS = { windows: "windows", macos: "macos" } as const;

export const downloadsPage: InfoPageContent = {
  path: DOWNLOADS_PATH,
  title: "Ductura za računalo",
  eyebrow: "Preuzimanja",
  heading: ["Ductura za računalo", "stiže uskoro."],
  lead: "Isti prostor za pisanje kao u pregledniku, i kad mreža zakaže. Instalacija ne treba; aplikacija za računalo je izbor, ne uvjet.",
  sections: [
    {
      id: DOWNLOAD_SECTIONS.windows,
      title: "Windows",
      blocks: [{ kind: "p", text: "U pripremi. Datum i verzija se ne objavljuju dok ih nitko nije odredio." }],
    },
    {
      id: DOWNLOAD_SECTIONS.macos,
      title: "macOS",
      blocks: [{ kind: "p", text: "U pripremi. Datum i verzija se ne objavljuju dok ih nitko nije odredio." }],
    },
    {
      id: "preglednik",
      title: "Do tada: preglednik",
      blocks: [{ kind: "p", text: "Prijava je ista kao u aplikaciji: računom AAI@EduHr." }],
    },
  ],
};

export const helpPage: InfoPageContent = {
  path: HELP_PATH,
  title: "Pomoć",
  eyebrow: "Pomoć",
  heading: ["Kako vam", "možemo pomoći?"],
  lead: "Odgovori na pitanja o prijavi, prvom dolasku i radu u Ducturi. Ako odgovor nije ovdje, na dnu stranice piše kome se javiti.",
  sections: [
    {
      id: "prijava",
      title: "Prijava",
      blocks: [
        {
          kind: "faq",
          items: [
            { question: "Kojim se računom prijavljujem?", answer: "Korisničkim računom AAI@EduHr, istim kojim se prijavljujete u Studomat i Merlin. Studenti i nastavnici koriste isti ulaz. Drugog načina prijave nema." },
            { question: "Gdje upisujem lozinku?", answer: "Lozinku upisujete samo kod AAI@EduHr. Ductura je ne vidi i ne traži." },
            { question: "Ne sjećam se korisničke oznake ili lozinke.", answer: ["Obratite se službi svoje matične ustanove. ", AAI_HELP] },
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
            { question: "Imam kod zadatka od nastavnika. Gdje ga upisujem?", answer: "Prvo se prijavite sustavom AAI@EduHr. Kod zadatka upisujete nakon prijave." },
            { question: "Što se otvori nakon prijave?", answer: "Vaš prostor, prema dodijeljenoj ulozi." },
            { question: "Što znam prije nego počnem pisati?", answer: ["Prvi ekran svakog zadatka kaže što nastavnik vidi i od kada. Pročitate ga prije prve rečenice. Više o tome piše na stranici ", { href: PRIVACY_PATH, label: "Privatnost" }, "."] },
          ],
        },
      ],
    },
    {
      id: "rad",
      title: "Rad u Ducturi",
      blocks: [
        {
          kind: "faq",
          items: [
            { question: "Što ako veza pukne tijekom pisanja?", answer: "Tekst se sprema na uređaju, a oznaka kaže je li stigao na poslužitelj. Rad napisan bez veze ostaje označen kao takav i nakon usklađivanja. Za predaju je potrebna veza." },
            { question: "Moram li koristiti AI?", answer: "Ne. Ništa u zadatku ne traži AI od studenta, a pomoćnik je moguć samo ako ga zadatak dopušta." },
            { question: "Tvrdi li Ductura tko je napisao rad?", answer: "Ne. Ductura prikazuje što je opaženo u uređivaču i ne računa nikakve mjere o studentu. Zaključak donosi čovjek." },
            { question: "Treba li instalirati aplikaciju?", answer: ["Ne. Ductura radi u pregledniku. Aplikacija za računalo je izbor, ne uvjet, i ", { href: DOWNLOADS_PATH, label: "stiže uskoro" }, "."] },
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
            { term: "Prepreka u pristupačnosti", text: ["Javite se administratoru svog fakulteta. Odgovor ćete dobiti najkasnije u roku od 15 dana. ", { href: "/pristupacnost", label: "Izjava o pristupačnosti" }] },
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
            { term: "Upute ili rok zadatka", text: "Koordinator pilota na vašoj ustanovi." },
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
        { kind: "p", text: "Za uvođenje Ducture na fakultet ili sveučilište javite se izravno timu Ducture." },
        { kind: "waiting", label: "Čeka vlasnika", text: "adresa e-pošte za ustanove. Isti podatak treba i gumbu „Javite se za uvođenje” na naslovnici." },
      ],
    },
    {
      id: "impresum",
      title: "Tko stoji iza Ducture",
      blocks: [{ kind: "waiting", label: "Čeka vlasnika", text: "naziv tvrtke, sjedište, OIB i adresa e-pošte." }],
    },
  ],
};

export const termsPage: InfoPageContent = {
  path: TERMS_PATH,
  title: "Uvjeti korištenja",
  eyebrow: "Uvjeti korištenja",
  heading: ["Pravila su kratka.", "Rad ostaje vaš."],
  lead: "Ductura je alat za pisanje i predaju studentskih radova koji bilježi nastanak rada. Pristup imaju samo korisnici ustanove koja je uvela Ducturu.",
  draft: "Konačan tekst potvrđuju vlasnik i pravnik.",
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
      blocks: [{ kind: "p", text: "Ductura prikazuje što je opaženo u uređivaču i ne računa nikakve mjere o studentu. Ništa od toga ne blokira predaju i ne ulazi u ocjenu. Odluku donose nastavnik i ustanova, ne sustav." }],
    },
    {
      id: "sadrzaj-i-prava",
      title: "Sadržaj i prava",
      blocks: [
        { kind: "p", text: "Autorska prava na rad ostaju kod autora." },
        { kind: "waiting", label: "Čeka pravnika", text: "licenca Ducturi za pohranu, prikaz nastavniku i izvoz te odnos prema pravilniku ustanove o intelektualnom vlasništvu." },
      ],
    },
    {
      id: "rad-bez-mreze",
      title: "Rad bez mreže",
      blocks: [
        { kind: "p", text: "Možete pisati i bez veze, a tekst se sprema na uređaju. Za predaju je potrebna veza s poslužiteljem." },
        { kind: "waiting", label: "Čeka pravnika", text: "ograničenje odgovornosti, razina usluge i održavanje." },
      ],
    },
    {
      id: "ai-pomocnik",
      title: "AI pomoćnik",
      blocks: [{ kind: "p", text: "Pomoćnik je isključen dok ne stigne pravno mišljenje. Kad bude dostupan, moguć je samo ako ga zadatak dopušta." }],
    },
    {
      id: "izmjene-uvjeta",
      title: "Izmjene uvjeta",
      blocks: [{ kind: "p", text: "Svaka objavljena inačica uvjeta trajno se bilježi, kao i vaš pristanak uz nju." }],
    },
    {
      id: "ugovorna-strana",
      title: "Ugovorna strana i mjerodavno pravo",
      blocks: [{ kind: "waiting", label: "Čeka pravnika", text: "je li ugovorna strana ustanova ili Ductura, je li pristanak uvjet za pristup nastavi te mjerodavno pravo i nadležnost." }],
    },
  ],
};

export const privacyPage: InfoPageContent = {
  path: PRIVACY_PATH,
  title: "Privatnost",
  eyebrow: "Privatnost",
  heading: ["Svjetlo pada", "samo na list."],
  lead: "Ductura bilježi samo ono što se događa u njezinom uređivaču. Sve izvan crte ostaje u mraku i ostaje vaše: druge kartice, glazba, poruke, kamera i mikrofon.",
  draft: "Konačan tekst potvrđuju vlasnik i pravnik, a formulacije još jednom provjerava službenik za zaštitu podataka.",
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
        { kind: "p", text: [{ b: "Vidite što i nastavnik." }, " Prije predaje rad vidite točno onako kako će ga on vidjeti. Svako njegovo otvaranje se zapisuje, a zapis vidite i vi."] },
        { kind: "p", text: "Nastavnik zadatka, mentor i administrator ustanove vide samo ono što im odnos prema radu dopušta." },
        { kind: "p", text: "Ductura prikazuje što je opaženo u uređivaču i ne računa nikakve mjere o studentu. Zaključak donosi čovjek." },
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
        { kind: "waiting", label: "Čeka pravnika", text: "pravna osnova za svaku skupinu podataka, tehnički zapisi, primatelji i prijenos izvan EU-a." },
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
        { kind: "waiting", label: "Čeka odluku", text: "rok čuvanja radova i zapisa nastanka (D-30, D-55). Rok se objavljuje tek kad je potvrđen." },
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
        { kind: "waiting", label: "Čeka pravnika", text: "postupak i rok odgovora na zahtjev." },
      ],
    },
    {
      id: "tko-obraduje",
      title: "Tko obrađuje podatke",
      blocks: [{ kind: "waiting", label: "Čeka pravnika", text: "voditelj obrade (ustanova ili Ductura), njegov naziv, adresa i kontakt te kontakt službenika za zaštitu podataka." }],
    },
  ],
};

export const INFO_PAGES = [downloadsPage, helpPage, contactPage, termsPage, privacyPage] as const;

/** The footer of every page: the same links as the home page's footer, in the same order. */
export const FOOTER_LINKS: readonly { readonly href: string; readonly label: string }[] = [
  { href: HELP_PATH, label: "Pomoć" },
  { href: CONTACT_PATH, label: "Kontakt" },
  { href: PRIVACY_PATH, label: "Privatnost" },
  { href: TERMS_PATH, label: "Uvjeti korištenja" },
  { href: "/pristupacnost", label: "Pristupačnost" },
  { href: "/stanje", label: "Stanje sustava" },
];

export const infoText = {
  skip: "Preskoči na sadržaj",
  contents: "Sadržaj stranice",
  footer: "Podnožje",
  draft: "Nacrt.",
  continueInBrowser: "Nastavite u pregledniku",
  signInNote: "Prijava je ista kao u aplikaciji: računom AAI@EduHr.",
};
