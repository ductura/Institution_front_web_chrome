# Izvor izgleda predanog rada

Datoteke su bajt po bajt iz `ductura/.github` @ `35b3386b2b6656383099b9cffdf5d4da3e7bc539`. Ne uređuju se; zbrojeve i svježinu prikazane inačice provjeravaju `scripts/css-uzora/ogradi.test.mjs` i `izvor.test.ts`; opisi su u `packages/app/src/host/submitted/uzor/`.

| Datoteka | Izvor u `prototipovi/` |
|---|---|
| `style.css` | `editor-nastavnik-predano/dist/style.css` |
| `reader.css` | `editor-nastavnik-predano/dist/predaja/reader.css` |
| `student.css` | `editor-student-predano/predaja/student.css` (bez crteža, kartica i crte uz citat; vrijedi i za nastavnika) |
| `reader.js` | `editor-nastavnik-predano/dist/predaja/reader.js` |

- Izvornici se ne učitavaju na zaslon. Zaslon učitava inačicu ograničenu na `[data-predani-rad]`; ona je u `packages/app` i prolazi sve provjere.
- `workshop.css` nije ovdje jer ga ekran predanog rada (`dist/predaja/index.html`) ne učitava.
- Fontovi, crtež i ogledni podaci nisu kopirani. Instrument Sans i Newsreader (OFL) aplikacija već ima.

## Dogovorene razlike na zaslonu

Naša mala odstupanja u stilu su u `packages/app/src/host/submitted/uzor/odstupanja.css`, svako uz razlog.

| Dio | U uzoru | Kod nas |
|---|---|---|
| Glavni gumb u svijetloj temi | zlatan | grafitni (WEB #2914) |
| Oznaka „Predano” u svijetloj temi | kontrast ispod 4,5 : 1 | tamnija zelena |
| Razdjelnik u zaglavlju | `border-left` 1 px | ista crta kao pozadina |
| Naslovi, pritisak gumba | | vraćene vrijednosti uzora, jer ih globalni stil aplikacije mijenja |

Obojena lijeva crta ne ide na zaslon (`crta-lint`; odluka orkestratora, Ductus #2077, c.7967320133). Pozadina i razmaci ostaju kao u uzoru.

| Dio | U uzoru | Kod nas |
|---|---|---|
| Citat (`.fr-quote`) | zlatna crta 2 px | bez crte, kurziv, kao u `student.css` |
| Istaknuti odlomak (`.paragraph.spotlight:before`, `.paragraph.comp-here:before`) | crta 3 px | bez crte |
| Reproducirani odlomak (`.playing-para`) | crta 3 px | bez crte |
| `.stacked p` | crvenkasta crta 2 px | bez crte |

## Skripta

`reader.js` je izvornik (`editor-nastavnik-predano/dist/predaja/reader.js`). Aplikacija pokreće `packages/app/src/host/submitted/reader.ts`: iste funkcije, istim imenima i redoslijedom, prenesene iz commita `35b3386b2b6656383099b9cffdf5d4da3e7bc539`. Kad se prototip promijeni, prenosi se razlika `reader.js` između tog i novog commita. `wordDiff` je iz `dist/ui.js`, izračuni iz `predaja/model.js`, ikone iz `studio/icons.js` (Lucide, ISC).

### Namjerne zamjene

| Mjesto u izvorniku | Kod nas | Razlog |
|---|---|---|
| `FolioModel`, `seed()`, `content()` iz oglednih podataka | `ReaderData` izvana | stvarni podaci |
| tekst odlomka u `markText` | `ports.fill` (naš motor) ili `textContent`; oznaka mjesta dodaje se u čvorove teksta | motor teksta |
| `localStorage`, događaj `storage`, `prepareDemo` | nema; postavke čitanja idu kroz `ports.onLook` | bez podataka rada u pregledniku |
| `document`, `<html>`, `<body>` | korijen i unutarnji element zaslona | zaslon živi unutar aplikacije |
| osluškivači i brojači bez gašenja | `destroy()` gasi sve | izlazak sa zaslona |
| `<main id="reading">` | `<section>` | stranica oko zaslona već ima `main` |
| fiksni naslov, „LH”, „Diplomski rad”, 7 poglavlja, V1 do V3 | iz podataka; bez ranijih verzija nema „Usporedbe” | stvarni podaci |
| znak „·” | zarez, dvotočka ili razmak | dogovor o izgledu |
| `swallow.svg`, crtež na naslovnici | naš znak, bez crteža | dogovor o izgledu |
| „Studentica” u potvrdi | „Autor” | kao u studentskom uzoru |
| razlike samo za poglavlja predane verzije | na kraju i „Promijenjeni naslovi” te „Uklonjeni odlomci” | naše verzije sadrže i naslove, a odlomak može posve nestati |
| kraj „O predaji” | mjesto za sadržaj aplikacije (`ports.onReceiptShown`) | povlačenje predaje, prilozi, ocjena |
| fokus se gubi kad `innerHTML` zamijeni gumb | vraća se na istu radnju | tipkovnica |
| tipke `F` i strelice svugdje | ne dok se piše u polje ni izvan zaslona | pristupačnost |
| broj u naslovu poglavlja dodaje skripta | naslov ostaje kako ga je autor napisao; sadržaj i nazivi ga pokazuju bez broja | inače „01 1. Uvod” |
| `download` | `ports.onReceipt`, `onText`; bez njih nema gumba | naša potvrda (PDF s poslužitelja) i tekst iz našeg motora |
| `preparePrint` | isti ispis, tekst crta naš motor | tablice, popisi i citati |
| cijeli rad stalno nacrtan | iznad 150 odlomaka preglednik crta samo poglavlja na ekranu; skok na mjesto se dotjera kad se visine izračunaju | rad od 100 stranica: klik je trajao oko sekunde |
| „Ogledni primjer”, „nema službenu valjanost”, prilozi | nema | tekst prototipa |

Bilješke, oznake čitanja, mjesto za nastavak, završni osvrt i „Prikaz studenta” samo su nastavnikovi. Dolaze s ED-NAST-PREDAN-OSNOVA kroz `parts`, kao što `student.js` zamjenjuje dijelove za studenta.

### Gdje stvarni podatak ulazi u HTML

Izvornik slaže oznake kroz `innerHTML`. Kod nas svaki od ovih podataka prolazi kroz `esc`; tekst odlomka i poruke idu kroz `textContent`.

| Podatak | Funkcije | U izvorniku |
|---|---|---|
| naslov rada | `cover`, `receipt` | u `cover` upisan ravno u oznake |
| vrsta rada, ustanova | `cover`, `receipt` | upisane ravno u oznake |
| autor, inicijali, nastavnik | `cover`, `receipt` | `h()`; inicijali upisani |
| naslov poglavlja | `label`, `toc`, `chapterName`, oznake gumba | **bez `h()` u `label` i `toc`** |
| tekst odlomka | `difference`, `wordDiff`, `results` | `h()`; `wordDiff` ima vlastiti `esc` |
| citat, tekst komentara, odgovor, ime | `commentBox` | `h()` |
| upit pretrage | `search` | `h()` u `value` |
| oznaka i datum predaje | `receipt`, `receiptCard`, `timeline` | oznaka upisana, datum kroz `h()` |
| oznake odlomaka i komentara | `data-p`, `data-act` | **bez `h()`** |

Test u `SubmittedView.dom.test.ts` stavlja `<img src=x onerror=…>` i navodnike u svako polje, a drugi provjerava da u složenim oznakama nema `style=`, `on…=`, `<style>` ni `<script>`.

### Nastavnikov zaslon

`teacher/teacher-parts.ts` dodaje nastavnikove dijelove, `teacher/TeacherSubmitted.tsx` spaja ih s podacima rada. Predan rad se otvara u njemu. Adresa s dodatkom (`?prikaz=mentorski`, `?studio=1`, `?komentar=…`) otvara mentorski prikaz s alatima, a „Cijeli rad” vodi natrag (`teacher/opens.ts`).

| Dio | U uzoru | Kod nas | Razlog |
|---|---|---|---|
| Poruka studentu | nije obavezna | bez nje se pregled ne može zaključiti | poslužitelj objavljuje poruku |
| Izmjena objavljenog osvrta uz tekst | student ga odmah vidi | ponovno je nacrt do novog zaključivanja | tako bilješke vodi poslužitelj |
| „Pitanje za obranu” | treća vrsta bilješke | nema je | poslužitelj nema tu vrstu |
| Mjesto za nastavak čitanja | pamti se | „Nastavi: …” vodi na prvo nepročitano poglavlje iza zadnjeg pročitanog | ruta za oznaku je samo za studentov vlastiti rad; okvir je nudi kroz `onPlace` |
| Podnaslovi, popisi, citati, tablice, slike | ogledni tekst ih nema | crta ih naš motor, na istom mjestu u tekstu | stvarni rad ih ima |
| „Mentorski prikaz”, „Studio”, „Reprodukcija” | tri poveznice | i kriteriji, predaja i dorada, sažetak procesa, konzultacije, susjedni radovi | ono što nastavnik danas ima na istom mjestu |
| „Razgovor” uz komentar | otvara mentorski prikaz | isto, na tom komentaru (`?komentar=<broj>`) | |
| „Obrana uživo” | poveznica | nema je | čeka oblik poruke za Studio |
| „Pročitaj kao studentica” | otvara studentski zaslon | nema ga | nastavnik nema studentsku prijavu |
| Neuspjelo učitavanje | nema ga | u „Bilješkama” piše što nije učitano i nudi „Pokušaj ponovno” | poslužitelj može ne odgovoriti |
| Odlomak uz komentar | samo citat | „Promijenjeno od V…” s razlikom, „Uklonjeno od V…” ili „Bez promjene od V…” | nastavnik vidi što se dogodilo s odlomkom; o tome je li popravak dobar ne piše ništa |
| Promijenjeni odlomci u radu | samo u „Usporedbi” | znak na lijevoj margini, gasi se u traci; na zaslonu do 620 px nema ga | isto, bez odlaska u „Usporedbu” |
| Sljedeći komentar | nema ga | „Sljedeći u radu” i tipka K (natrag Shift i K) | redom kojim stoje u tekstu |
| Pisanje bilješke i osvrta | prazno polje | „Iz banke” umeće nastavnikov spremljeni komentar | ista banka kao u mentorskom prikazu |
| Nakon zaključivanja | „Gotovo” | uz to „Sljedeći rad”, kad ga u zadatku ima | |
