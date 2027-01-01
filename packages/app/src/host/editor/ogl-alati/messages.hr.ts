import type { LengthGoal } from "./length-goal";

const count = new Intl.NumberFormat("hr-HR", { maximumFractionDigits: 2 });

export const oglAlatiHr = {
  length: {
    signIn: "Prijavite se ponovno da biste vidjeli opseg prema pravilima fakulteta.",
    unavailable: "Pravila fakulteta o opsegu trenutačno nije moguće učitati.",
    goal: (goal: LengthGoal, measure: number) => {
      const n = (value: number) => count.format(value);
      const wanted = goal.min !== null && goal.max !== null ? `od ${n(goal.min)} do ${n(goal.max)}`
        : goal.min !== null ? `najmanje ${n(goal.min)}`
        : goal.max !== null ? `najviše ${n(goal.max)}`
        : `oko ${n(goal.target ?? 0)}`;
      const unit = goal.unit === "cards"
        ? `karticama (1 kartica = ${n(goal.cardChars)} znakova s razmacima)`
        : "znakovima s razmacima";
      const check = goal.verified ? "" : " Pravilo je preporuka; provjerite ga u službenim uputama.";
      return `Glavni tekst bez bilježaka u ${unit}: ${n(measure)}. Pravila fakulteta: ${wanted}.${check}`;
    },
  },
  statement: {
    copy: "Izjavu o broju riječi u međuspremnik",
    copied: "Izjava je u međuspremniku.",
    manual: "Međuspremnik nije dostupan. Označite tekst izjave i prenesite ga sami:",
    text: (words: string, chars: string) =>
      `Broj riječi (s bilješkama): ${words}. Broj znakova s razmacima u glavnom tekstu: ${chars}. Naslovi, sadržaj, sažetak, popis literature i izjave nisu uračunati.`,
  },
  export: {
    menuEntry: "Izvoz rada",
    title: "Izvoz rada",
    uncited: {
      title: "Izvori koje niste naveli u tekstu",
      note: "Ne ulaze u popis literature. Označite one koje ipak želite u Wordu i PDF-u.",
      once: "Vrijedi samo za ovaj izvoz. Rad se ne mijenja.",
      tooMany: "Možete dodati najviše 100 izvora. Odznačite neke ili označite sve.",
      added: (count: number) => {
        if (count === 0) return "Bez dodatnih izvora";
        const teen = count % 100 >= 11 && count % 100 <= 14;
        if (!teen && count % 10 === 1) return `S ${count} dodatnim izvorom`;
        return !teen && count % 10 >= 2 && count % 10 <= 4 ? `S ${count} dodatna izvora` : `S ${count} dodatnih izvora`;
      },
    },
    colors: {
      label: "Bez boja markera",
      note: "Vrijedi samo za ovaj Word ili PDF. U radu boje ostaju.",
    },
    lists: {
      label: "S popisima tablica, slika, ispisa i formula",
      note: "Vrijedi za Word dokument.",
      notPlain: "Popisi ne idu uz Word bez boja markera.",
    },
    indexWordOnly: "Kazalo pojmova zasad ulazi samo u Word dokument. U PDF-u ga nema.",
    docx: { title: "Word dokument", note: "DOCX, naslovi, slike, tablice i fusnote" },
    print: { title: "Ispis i PDF", note: "Odaberi spremanje PDF-a u prozoru za ispis" },
    txt: { title: "Običan tekst", note: "TXT" },
    tei: {
      title: "TEI XML",
      note: "Tekst, bilješke i citirani izvori. Slike su opisane riječima.",
      publication: "Radna inačica za osobnu uporabu.",
      manuscript: "Izvoz otvorenog teksta rada.",
      untitled: "Rad bez naslova",
      image: "Slika bez opisa.",
      failed: "Izvoz u TEI XML nije uspio. Provjerite sadržaj rada pa pokušajte ponovno.",
    },
    latex: { title: "LaTeX", note: "TEX, za odsjeke koji ga traže" },
    copy: { title: "Stavi tekst u međuspremnik", note: "Odabrani dio ili cijeli rad" },
    page: { title: "Oblik stranice", note: "Margine, prored i numeriranje" },
    evidence: { title: "Preuzmi svoju evidenciju", note: "Nije predaja" },
    note: "Komentari, osobne bilješke, isječci i povijest ostaju izvan dokumenta. Provjeri prijelome i navode u završnoj datoteci.",
    close: "Zatvori",
    txtStarted: "Datoteka je spremljena na uređaju.",
    copied: "Tekst je stavljen u međuspremnik.",
    copiedSelection: "Odabrani tekst je stavljen u međuspremnik.",
    empty: "Nema teksta za izvoz.",
    manualTitle: "Stavi tekst u međuspremnik",
    manualNote: "Preglednik ne dopušta pristup međuspremniku. Označi tekst i stavi ga u međuspremnik ručno (Ctrl+C).",
  },
  panels: {
    menuEntry: "Prilagodi panele",
    title: "Prilagodi panele",
    device: "Uređaj",
    devices: { desktop: "Računalo i tablet", mobile: "Mobitel" },
    layout: "Raspored",
    layouts: ["Pisanje", "Istraživanje", "Završni pregled"],
    left: "Lijevi panel",
    right: "Desni panel",
    leftNames: { figures: "Prikazi i fusnote", stash: "Odloženo", progress: "Napredak", deadlines: "Rokovi", thread: "Nit rada" },
    rightNames: { sources: "Izvori", comments: "Mentor", review: "Pregled", work: "Rad", assistant: "Pomoćnik" },
    up: (name: string) => `Pomakni gore: ${name}`,
    down: (name: string) => `Pomakni dolje: ${name}`,
    note: "Odabrani raspored postaje aktivan za taj uređaj. Kartica Rad uvijek ostaje dostupna. Sve naredbe ostaju dostupne kroz pretraživanje alata.",
    save: "Spremi raspored",
    reset: "Vrati početno",
    saved: "Raspored je spremljen na uređaju.",
  },
  sentence: {
    menuEntry: "Duljina rečenica",
    title: "Duljina rečenica",
    source: "Odabrani tekst ili odlomak",
    note: "Duljine služe za usporedbu. Kratice i decimalne točke mogu utjecati na podjelu rečenica.",
    empty: "Postavi kursor u odlomak ili označi tekst.",
    close: "Zatvori",
  },
} as const;
