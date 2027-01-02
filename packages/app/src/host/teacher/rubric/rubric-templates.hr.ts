// OC-31: built-in Croatian rubric templates. General teaching examples, not a faculty's rules; the teacher edits
// everything before saving. Each criterion compares one thing across its three levels and has no points.
import type { Rubric } from "./rubric-model";

const LEVELS = ["Početno", "Ostvareno", "Razrađeno"] as const;
/** [id, title, descriptors from the lowest level to the highest] */
type Row = readonly [id: string, title: string, low: string, middle: string, high: string];

// The template's name is part of the id: marks follow a criterion's id, so "Izvori" of two templates must not share one.
const build = (prefix: string, rows: readonly Row[]): Rubric => rows.map(([id, title, ...texts]) => ({
  id: `${prefix}-${id}`, title,
  levels: [
    { label: LEVELS[0], descriptor: texts[0] },
    { label: LEVELS[1], descriptor: texts[1] },
    { label: LEVELS[2], descriptor: texts[2] },
  ],
}));

export type RubricTemplate = { readonly id: string; readonly name: string; readonly rubric: Rubric };

export const rubricTemplatesHr: readonly RubricTemplate[] = [
  { id: "seminar", name: "Seminarski rad", rubric: build("seminar", [
    ["tema", "Tema i cilj", "Uvod imenuje temu.", "Uvod imenuje temu i cilj rada.", "Uvod imenuje temu i cilj te objašnjava zašto je pitanje važno za kolegij."],
    ["razrada", "Razrada teme", "Rad prepričava sadržaj izvora.", "Rad povezuje sadržaj izvora s ciljem.", "Rad uspoređuje izvore i iz usporedbe izvodi vlastite zaključke."],
    ["struktura", "Struktura", "Tekst je podijeljen na odlomke.", "Uvod, razrada i zaključak imaju svoju ulogu.", "Svako poglavlje nastavlja prethodno i vodi prema cilju iz uvoda."],
    ["izvori", "Izvori i navođenje", "Popis literature sadrži korištene izvore.", "Tvrdnje preuzete iz izvora imaju navod u tekstu i zapis u popisu.", "Navodi su potpuni i u istom stilu, a uz ključne tvrdnje stoji više izvora."],
    ["zakljucak", "Zaključak", "Zaključak ponavlja temu.", "Zaključak sažima glavne nalaze.", "Zaključak odgovara na cilj iz uvoda i navodi što ostaje otvoreno."],
    ["jezik", "Jezik i oblikovanje", "Tekst se može pratiti uz ponovno čitanje pojedinih rečenica.", "Rečenice su jasne, a oblikovanje slijedi upute zadatka.", "Rečenice su jasne, stručni pojmovi objašnjeni, a oblikovanje ujednačeno u cijelom radu."],
  ]) },
  { id: "esej", name: "Esej", rubric: build("esej", [
    ["teza", "Teza", "Tekst imenuje temu.", "Uvod iznosi tezu.", "Uvod iznosi tezu kojoj se može prigovoriti i najavljuje kako će se braniti."],
    ["argumentacija", "Argumentacija", "Tekst iznosi tvrdnje.", "Uz tvrdnje stoje razlozi.", "Uz tvrdnje stoje razlozi i primjeri koji zajedno podupiru tezu."],
    ["protuargument", "Drukčija gledišta", "Tekst iznosi autorovo gledište.", "Tekst predstavlja i jedno drukčije gledište.", "Tekst predstavlja drukčije gledište i obrazloženo odgovara na njega."],
    ["izvori", "Uporaba izvora", "Tekst spominje pročitano.", "Tekst navodi izvore uz preuzete misli.", "Tekst navodi izvore i razlikuje njihove misli od autorovih."],
    ["tijek", "Tijek teksta", "Svaki odlomak ima svoju temu.", "Odlomci slijede redoslijed najavljen u uvodu.", "Prijelazi među odlomcima pokazuju kako jedna misao proizlazi iz druge."],
    ["izraz", "Jezik i izraz", "Tekst se može pratiti uz ponovno čitanje pojedinih rečenica.", "Rečenice su jasne i pravopisno uredne.", "Rečenice su jasne i pravopisno uredne, a izbor riječi odgovara čitatelju i temi."],
  ]) },
  { id: "istrazivacki", name: "Istraživački rad", rubric: build("istrazivacki", [
    ["pitanje", "Istraživačko pitanje", "Rad imenuje područje istraživanja.", "Rad postavlja istraživačko pitanje.", "Rad postavlja pitanje na koje se odabranim podacima može odgovoriti."],
    ["literatura", "Pregled literature", "Pregled nabraja ranije radove.", "Pregled sažima ranije nalaze o pitanju.", "Pregled uspoređuje ranije nalaze i pokazuje što još nije istraženo."],
    ["metoda", "Metoda", "Rad imenuje metodu.", "Rad opisuje uzorak, postupak i način obrade.", "Rad opisuje postupak tako da se može ponoviti i obrazlaže izbor metode."],
    ["rezultati", "Rezultati", "Rad iznosi prikupljene podatke.", "Rad prikazuje rezultate redom istraživačkih pitanja.", "Rad prikazuje rezultate redom pitanja, a tablice i slike objašnjava u tekstu."],
    ["rasprava", "Rasprava i ograničenja", "Rasprava ponavlja rezultate.", "Rasprava povezuje rezultate s pitanjem.", "Rasprava uspoređuje rezultate s literaturom i navodi ograničenja istraživanja."],
    ["etika", "Etika i podaci", "Rad navodi odakle su podaci.", "Rad navodi kako su podaci prikupljeni i zaštićeni.", "Rad navodi zaštitu podataka, pristanak sudionika kad ih ima i gdje se podaci mogu provjeriti."],
    ["navodenje", "Izvori i navođenje", "Popis literature sadrži korištene izvore.", "Tvrdnje preuzete iz izvora imaju navod u tekstu i zapis u popisu.", "Navodi su potpuni i u istom stilu, a pregled se oslanja na izvorne znanstvene radove."],
  ]) },
  { id: "zavrsni", name: "Završni rad", rubric: build("zavrsni", [
    ["cilj", "Problem i cilj", "Uvod opisuje područje rada.", "Uvod opisuje problem i cilj.", "Uvod opisuje problem, cilj i doprinos koji rad želi dati."],
    ["teorija", "Teorijski okvir", "Rad objašnjava osnovne pojmove.", "Rad objašnjava pojmove i teorije potrebne za cilj.", "Rad uspoređuje teorije i obrazlaže koju primjenjuje na problem."],
    ["metodologija", "Metodologija", "Rad imenuje pristup.", "Rad opisuje pristup i korake.", "Rad opisuje pristup i korake te obrazlaže zašto odgovaraju cilju."],
    ["analiza", "Analiza i rezultati", "Rad opisuje građu.", "Rad raščlanjuje građu prema cilju.", "Rad raščlanjuje građu prema cilju i nalaze potkrepljuje podacima ili primjerima."],
    ["samostalnost", "Vlastiti doprinos", "Rad prenosi nalaze iz izvora.", "Rad nalaze iz izvora primjenjuje na svoj problem.", "Rad iz primjene izvodi vlastite zaključke ili prijedloge."],
    ["zakljucak", "Zaključak", "Zaključak sažima poglavlja.", "Zaključak odgovara na cilj.", "Zaključak odgovara na cilj, navodi ograničenja i predlaže nastavak."],
    ["izvori", "Izvori i navođenje", "Popis literature sadrži korištene izvore.", "Tvrdnje preuzete iz izvora imaju navod u tekstu i zapis u popisu.", "Navodi su potpuni i u istom stilu, a uz ključne tvrdnje stoji više izvora."],
    ["oblik", "Jezik i oblikovanje", "Tekst se može pratiti uz ponovno čitanje pojedinih rečenica.", "Rečenice su jasne, a oblikovanje slijedi upute.", "Rečenice su jasne, pojmovi ujednačeni, a oblikovanje slijedi upute u cijelom radu."],
  ]) },
];
