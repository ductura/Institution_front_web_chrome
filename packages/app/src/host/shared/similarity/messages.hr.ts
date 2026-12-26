// Interface text (hr) of "Provjera podudarnosti" (D-260). The words of PRODUCT.md §5 that judge the person never stand here.
import type { Category } from "./model";

const number = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 1 });
const one = (n: number) => n % 10 === 1 && n % 100 !== 11;
const words = (n: number) => `${number.format(n)} ${one(n) ? "riječ" : "riječi"}`;
const places = (n: number) => `${number.format(n)} ${one(n) ? "mjesto" : "mjesta"}`;
const sources = (n: number) => `${number.format(n)} ${one(n) ? "izvor" : "izvora"}`;

export const similarityMessages = {
  title: "Provjera podudarnosti",
  loading: "Učitavanje provjere…",
  unavailable: "Provjera se nije učitala. Provjerite vezu i pokušajte ponovno.",
  notFound: "Rad nije pronađen ili nemate pristup.",
  nothingSaved: "U radu još nema spremljenog teksta. Kad se spremi prvi dio, provjeru možete pokrenuti ovdje.",
  retry: "Pokušaj ponovno",
  back: "Natrag na rad",
  off: "Provjera podudarnosti nije uključena na vašoj ustanovi.",
  notSubmitted: "Rad još nije predan. Provjera se može pokrenuti nakon predaje.",
  none: "Ovaj rad još nije provjeren.",
  noneHint: "Tekst se uspoređuje s dostupnim izvorima i dobivate popis mjesta koja se podudaraju.",
  running: "Provjera je u tijeku. Izvještaj će se prikazati sam.",
  failed: "Provjera nije uspjela. Pokrenite je ponovno.",
  outdated: "Rad se promijenio nakon zadnje provjere.",
  unreadable: {
    too_little_text: "U radu ima premalo teksta za usporedbu.",
    not_readable: "Tekst rada nije se mogao pročitati.",
  },
  start: "Pokreni provjeru",
  starting: "Pokretanje…",
  startAgain: "Provjeri ponovno",
  wait: "Previše provjera u kratkom vremenu. Pričekajte malo pa pokušajte ponovno.",
  startFailed: "Provjera se nije pokrenula. Pokušajte ponovno.",
  onlyYou: "Provjeru prije predaje vidite samo vi. Nastavnik je ne vidi.",
  shareLabel: "podudarnost",
  share: (n: number) => `${number.format(n)} %`,
  shareWords: (matched: number, counted: number) => `${number.format(matched)} od ${words(counted)}`,
  summary: (p: number, s: number) => `${places(p)}, ${sources(s)}`,
  checkedAt: (iso: string) => `Provjereno ${new Intl.DateTimeFormat("hr-HR", { dateStyle: "long", timeStyle: "short", timeZone: "Europe/Zagreb" }).format(new Date(iso))}`,
  note: "Postotak pokazuje koliko se riječi podudara s pronađenim izvorima. Ne govori o autorstvu ni o namjeri, ne zaustavlja predaju i ne ulazi u ocjenu.",
  internet: (read: { passages: number; notSearched: number; pages: number; wholeWeb: boolean } | null) =>
    read === null ? "Internet nije pretražen."
      : read.wholeWeb ? `Na internetu je pretraženo ${read.passages - read.notSearched} od ${read.passages} odlomaka rada. Pročitanih stranica: ${read.pages}.`
      : "Na internetu su pretražene samo stranice koje je sustav već čitao.",
  empty: "U dostupnim izvorima nema podudaranja.",
  bySource: "Udio po izvorima",
  map: "Mjesta podudaranja kroz rad",
  mapPlace: (n: number, of: number) => `Mjesto ${n} od ${of}`,
  filters: "Prikaz mjesta",
  all: "Sve",
  filterNote: "Odabir mijenja samo prikaz. Postotak ostaje isti.",
  minWords: "Duljina",
  minWordsOption: (n: number) => (n === 0 ? "sva mjesta" : `najmanje ${n} riječi`),
  nothingShown: "Nijedno mjesto ne odgovara odabiru.",
  showAll: "Prikaži sve",
  previous: "Prethodno mjesto",
  next: "Sljedeće mjesto",
  position: (n: number, of: number) => `${n} od ${of}`,
  print: "Ispis ili PDF",
  work: "Tekst rada",
  sources: "Izvori",
  chosen: "Odabrano mjesto",
  choose: "Odaberite označeno mjesto u tekstu i ovdje će se prikazati isti dio izvora.",
  inWork: "U radu",
  inSource: "U izvoru",
  noPassage: "Odlomak izvora nije dostupan.",
  page: (n: number) => `stranica ${n}`,
  words,
  openCopy: "Otvori izvor na ovom mjestu",
  openCopyHint: "Otvara se spremljena preslika izvora s crveno označenim istim dijelom.",
  address: "Izvorna adresa",
  onlySource: "Samo ovaj izvor",
  allSources: "Svi izvori",
  sourceFacts: (percent: number, count: number) => `${number.format(percent)} %, ${places(count)}`,
  read: (iso: string) => `pročitano ${new Intl.DateTimeFormat("hr-HR", { dateStyle: "short", timeZone: "Europe/Zagreb" }).format(new Date(iso))}`,
  notCompared: "Siva mjesta nisu uspoređena s izvorima: popis literature, bilješke samo s podacima o izvoru i predložak zadatka.",
  newWindow: "(otvara se u novoj kartici)",
  categories: {
    uncited: { name: "Bez navoda izvora", about: "Riječi se podudaraju, a uz mjesto nema navoda." },
    "cited-without-quotes": { name: "Navod bez navodnika", about: "Izvor je naveden, ali isti tekst nije u navodnicima." },
    "own-earlier": { name: "Vlastiti raniji rad", about: "Podudara se s ranijim radom iste osobe." },
    "correctly-cited": { name: "Citat s navodom", about: "U navodnicima je i ima izvor. Ne ulazi u postotak." },
  } satisfies Record<Category, { name: string; about: string }>,
} as const;
