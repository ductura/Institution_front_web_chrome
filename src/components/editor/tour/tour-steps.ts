import type { TourStep } from "./SpotlightTour";

// ED-VODIC: the approved 24 steps (vodic-koraci-prijedlog.md). Every target is a list of selectors tried together:
// the first one that is on the page and has a size is lit. The phone variants name the bottom bar's buttons
// (`[data-dock]`), because the parts behind them are not on screen at 400 px. A step with no target on the page is
// skipped by the tour itself.
const TOOLS = "[data-student-tools]";
const PANEL = (group: string, dock: string) => `[data-right-tabs] [role="tab"][data-group="${group}"], [data-dock="${dock}"]`;

export const TOUR_STEPS: readonly TourStep[] = [
  { section: "Gornja traka", title: "Načini rada", text: "Pisanje, Čitanje i Provjera: isti rad, tri pogleda.", target: 'nav[aria-label="Način rada"]' },
  { section: "Gornja traka", title: "Stanje spremanja", text: "Ovdje vidite je li tekst spremljen na poslužitelj.", target: "button[data-save], button[data-cloud]" },
  { section: "Gornja traka", title: "Pogled mentora", text: "Pogledajte kako vaš rad vidi mentor.", target: '[title="Kako vidi nastavnik"]' },
  { section: "Gornja traka", title: "Predaj rad", text: "Glavna radnja: predaja rada nastavniku.", target: 'a[href$="/predaja"]' },

  { section: "Lijevi stupac", title: "Rad i kolegij", text: "Prebacivanje između vaših radova.", target: "[data-rail-faculty]" },
  { section: "Lijevi stupac", title: "Sadržaj rada", text: "Poglavlja rada i dodavanje novog gumbom +.", target: 'nav[aria-label="Naslovi u radu"], [data-dock="contents"]' },
  { section: "Lijevi stupac", title: "Pronađi alat", text: "Svaka naredba na jednom mjestu. Prečac je Ctrl K.", target: 'button[data-rail-row="find"]' },
  { section: "Lijevi stupac", title: "Struktura, bilješke, povijest", text: "Struktura rada, Moje bilješke i Povijest rada.", target: '[data-rail-sections], details[data-rail-group="structure"]' },
  { section: "Lijevi stupac", title: "Cilj za danas", text: "Brojač riječi i rok na jednom mjestu.", target: "button[data-rail-foot]" },
  { section: "Lijevi stupac", title: "Prikaz", text: "Veličina, tema i raspored.", target: "details[data-rail-view]" },

  { section: "Alatna traka", title: "Poništi i ponovi", text: "Vratite ili ponovite zadnju promjenu.", target: `${TOOLS} [data-toolbar-group="history"]` },
  { section: "Alatna traka", title: "Stil odlomka i oblikovanje", text: "Podebljano, kurziv, popis i citat.", target: `${TOOLS} :is([data-toolbar-group="block"], [data-toolbar-group="text"], [data-toolbar-group="blocks"]), select[aria-label="Stil odlomka"]` },
  { section: "Alatna traka", title: "Navod", text: "Umetnite izvor iz literature. U tekstu to radi i znak @.", target: `${TOOLS} [data-tool="cite"]` },
  { section: "Alatna traka", title: "Umetni", text: "Tablica, slika i fusnota.", target: `${TOOLS} [data-tool="insert"]` },
  { section: "Alatna traka", title: "Pisanje bez ometanja", text: "Sakrijte panele i ostanite samo s tekstom.", target: `${TOOLS} [data-tool="focus"]` },
  // The sample's top bar has no "Reprodukcija": it is listed under "Svi alati i naredbe". A tour step with no such button on the page is skipped.
  { section: "Alatna traka", title: "Svi alati i naredbe", text: "Sve naredbe na jednom mjestu, među njima Reprodukcija: pregled nastanka rada, korak po korak.", target: `${TOOLS} button[data-toolbar-action="more"]` },

  { section: "List", title: "Naslov i sadržaj", text: "Nastaju sami iz poglavlja koja dodate.", target: "article.sheet h1, article.sheet" },
  { section: "List", title: "Pisanje", text: "Naredbe počinju znakom /, a navod znakom @.", target: '.ProseMirror[contenteditable="true"], [data-dock="write"]' },

  { section: "Desni panel", title: "Mentor", text: "Komentari i plan dorade.", target: PANEL("comments", "mentor") },
  { section: "Desni panel", title: "Izvori", text: "Literatura vašeg rada.", target: PANEL("sources", "sources") },
  { section: "Desni panel", title: "Pregled", text: "Lekta i provjere teksta.", target: PANEL("review", "check") },
  { section: "Desni panel", title: "Rad", text: "Podaci, rokovi, povijest, usporedbe i predaja.", target: PANEL("work", "work") },
  { section: "Desni panel", title: "Pomoćnik", text: "Pitajte pomoćnika kad zapnete.", target: PANEL("assistant", "assistant") },

  { section: "Donja traka", title: "Donja traka", text: "Broj riječi, Lekta, povećanje, tema i izvoz u Word.", target: 'footer[aria-label="Stanje rada"]' },
];

/** EF-237: the steps of the short tour: the modes, saving, submitting, the contents, every command, citing, writing and the mentor. */
export const BASIC_TITLES: readonly string[] = ["Načini rada", "Stanje spremanja", "Predaj rad", "Sadržaj rada", "Pronađi alat", "Navod", "Pisanje", "Mentor"];
