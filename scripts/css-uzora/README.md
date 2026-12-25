# css-uzora: stil prototipa bez prepisivanja

Izvornik prototipa ostaje u repou bajt po bajt. Skripta iz njega radi stil koji vrijedi samo na jednom zaslonu. Mijenja selektore i imena animacija, nikad vrijednosti. Provjeru pokreće `pnpm test:helpers` u CI-ju.

## Kako se koristi

1. Kopiraj CSS prototipa bez izmjena, u `docs/uzori/<zaslon>/`, npr. `docs/uzori/reprodukcija/stil.css`.
2. Uz zaslon napiši opis, npr. `packages/app/src/host/teacher/n09/uzor/stil.uzor.json`:

```json
{
  "izvor": { "repo": "ductura/.github", "commit": "35b3386b2b6656383099b9cffdf5d4da3e7bc539", "putanja": "prototipovi/reprodukcija-izgled/izvor/stil.css" },
  "datoteka": "/docs/uzori/reprodukcija/stil.css",
  "sha256": "b9f50e6a2c25e13e61f3a359e7c2e95eb4908ae0e84d4ab3bb1ccdae655d4ca9",
  "izlaz": "stil.ograden.css",
  "odstupanja": "odstupanja.css",
  "korijen": ".rp-uzor",
  "izvan": [".rp-izvan"],
  "kljuc": "rp"
}
```

3. Pokreni `pnpm css:uzora`. U komponentu uvezi samo izlaz: `import "./uzor/stil.ograden.css"`. Klase u HTML-u ostaju kao u prototipu.

## Polja

| Polje | Značenje |
| --- | --- |
| `korijen` | Klasa elementa koji zamjenjuje `:root` i `html`. Jedna klasa ili jedan atribut. |
| `tijelo` | Klasa elementa koji zamjenjuje `body`, kad to nije isti element. Treba kad `:root` i `body` postavljaju isto svojstvo. |
| `izvan` | Klase dijaloga i ladica koji se crtaju izvan korijena. Dobivaju varijable i sva pravila, bez rasporeda `body`. Element nosi `korijen` ili `izvan`, ne oboje. |
| `dokument` | Atributi koje aplikacija drži na `<html>`. Zadano `["data-theme"]`. Ostala stanja s `html` i `body` prelaze na korijen. |
| `kljuc` | Prefiks imena animacija, da se `@keyframes` ne sudare. |
| `animacije` | Imena animacija iz druge datoteke istog uzora. |
| `fontovi` | `izostavi` ili `zadrzi`; obavezno kad datoteka ima `@font-face`, jer se on ne može ograničiti. |
| `url` | `zadrzi` kad su putanje u `url()` provjerene. |
| `datoteka` | Izvornik. S kosom crtom na početku putanja je od korijena repoa, inače od mape opisa. |
| `izostavi` | Deklaracije kojih u našoj inačici nema: `[{ "selektor": ".fr-quote", "svojstvo": "border-left", "razlog": "bez obojene lijeve crte" }]`. Selektor je cijeli popis ispred `{`. Pada ako ga u izvorniku nema. |
| `odstupanja` | Naša odstupanja, pisana selektorima prototipa. Dodaju se iza kopije u isti izlaz. |
| `upozorenja` | Objašnjenje za svako upozorenje: `{ "tekst upozorenja": "zašto je u redu" }`. Bez njega provjera pada. |

## Odstupanja

Svako pravilo ima kratak razlog u komentaru. Svijetla tema u aplikaciji ima grafitni glavni gumb i naslove u fontu sučelja (WEB #2914), pa se to upisuje ovdje. Tamna tema ostaje kao u prototipu. Primjer za reprodukciju:

```css
/* Svijetla tema iz #2914: glavni gumb nije zlatan. */
:root[data-theme=light]{--btn:var(--cta-fill);--btn-hover:var(--cta-fill-hover);--btn-text:var(--cta-fill-ink)}
/* Svijetla tema iz #2914: naslovi u fontu sučelja. */
:root[data-theme=light] .th h2{font-family:var(--ff-display);font-weight:var(--fw-heading)}
```

## Na što treba paziti

- Svaki selektor dobiva točno jednu klasu više, pa redoslijed prednosti unutar prototipa ostaje isti. Pravila aplikacije s jednom klasom mogu izgubiti od pravila prototipa.
- Varijable prototipa (`--ink`, `--paper`, `--line`) vrijede unutar korijena i mogu promijeniti komponente aplikacije koje su u njemu.
- `rem` ovisi o veličini slova na `<html>` aplikacije.
- Skripta odbija ugniježđena pravila, `@import`, `@property` te `body` usred selektora ili unutar zagrada.

# uzor:usporedi: je li naš zaslon isti kao prototip

`pnpm uzor:usporedi <opis.usporedba.json>` (ili `--svi` za sve opise u repou) otvara prototip i naš zaslon, na obje strane radi isto i ispisuje samo razlike, jedan redak po uzroku. Nije dio `ci-ok`.

| Izlaz | Značenje |
| --- | --- |
| 0 | `jednako u svemu što je izmjereno` |
| 1 | ima razlika |
| 2 | neispravan opis |
| 3 | `NIJE POTPUNA`: u izmjerenom nema razlika, ali nešto nije izmjereno (stranica se nije otvorila, kontrola nije dosegnuta, granica istraživanja, premalo elemenata, nijedna kontrola, razvojni način, izgradnja s nespremljenim izmjenama, popis probnih podataka ne postoji, `--svi` bez ijednog opisa). To nije dokaz jednakosti. |

## Gotova izgradnja

Mjerodavna je samo gotova izgradnja (`next build` + `next start`). U razvojnom načinu dio stilova stigne drugim redom ili uopće ne stigne, pa „bez razlika” ondje nije dokaz.

- `nas.adresa` bez poslužitelja, npr. `/aplikacija/student`: alat sam izgradi i pokrene našu aplikaciju, jednom za sve opise, i ugasi je na kraju, i kad se usporedba prekine. Gradi u svoju mapu (`packages/app/.next/usporedba`), pa ne smeta izgradnji ni razvojnom načinu s kojima radiš. Odgovore daje `priprema`; aplikacija ne zove nijedan poslužitelj.
- Dokaz navodi commit i nespremljene izmjene u trenutku izgradnje. Izgradnja s nespremljenim izmjenama nije izlaz 0.
- `--bez-izgradnje` pokreće izgradnju iz prethodne usporedbe. Brže je za rad, ali nikad nije izlaz 0.
- Ako se aplikacija ne izgradi ili ne pokrene, izlaz je 3.
- Puna adresa: poslužitelj pokreni sam, iz gotove izgradnje. Prepozna li alat razvojni način, to napiše i izlaz ne može biti 0.
- Imena klasa iz `*.module.css` u gotovoj su izgradnji skraćena, pa opis s našim selektorom `[class*=…]` nije ispravan. Na strani uzora smije ostati. Koristi data-atribut, ulogu ili `aria-*`. Za učitavanje aplikacije prije otvaranja zaslona: `[aria-busy=true], [data-ulaz]`.

## Opis

```json
{
  "uzor": { "adresa": "D:/prototipovi/reprodukcija-izgled/reprodukcija.html" },
  "nas": { "adresa": "/aplikacija/rad/1", "cekaj": "[data-reprodukcija]", "priprema": "packages/app/e2e/uzori/reprodukcija.priprema.mjs" },
  "korijeni": [["body", "[data-reprodukcija]"]],
  "kljuc": "rp",
  "probniPodaci": ["Ana Ogledni", { "selektor": ".ime-studenta" }],
  "odstupanja": [{ "selektor": "#play", "svojstvo": "background-color", "razlog": "svijetla tema iz #2914: grafitni gumb" }]
}
```

| Polje | Značenje |
| --- | --- |
| `uzor`, `nas` | `adresa`: mrežna, ili putanja datoteke (od korijena repoa ili puna), s upitom ako treba; `nas` i put u našoj aplikaciji od `/aplikacija`. `{tema}` se zamjenjuje s `dark` ili `light`. `cekaj`: element koji znači da je zaslon spreman. `priprema`: skripta prije otvaranja. `mapa`: najviša mapa koju lokalni uzor čita; zadano je mapa iznad one u kojoj je HTML. |
| `uzor.izvor` | `{ "repo": "...", "commit": "...", "putanja": "..." }` kad je uzor izvađen iz gita pa mu se commit ne može pročitati. |
| `nas.verzija` | Adresa koja vraća commit izgrađene aplikacije. Bez nje dokaz piše da verzija nije potvrđena. |
| `korijeni` | Parovi korijena: `[uzor, naš]`. Zadano `body`. Dijalog izvan korijena navodi se kao drugi par; pojavi li se izvan korijena nešto što nije navedeno, usporedba nije potpuna. |
| `odstupanja` | Dogovorene razlike: `selektor` (vrijedi i za sve unutar njega), `svojstvo` (ime svojstva, vrsta iz ispisa ili `*`) i `razlog`; sve troje je obvezno. `*` na cijelom korijenu nije dopušten. Razlika bez elementa (adresa, konzola, slika) ne može se prihvatiti. Za očekivani neuspjeli odgovor poslužitelja postoji `ocekivaniOdgovori`. Broj prihvaćenih razlika i popis s razlozima pišu u dokazu, a ono odstupanje koje se više ne pojavljuje ispisuje se. |
| `omotaci` | Naši elementi kojih u uzoru nema, a nisu vidljivi: `selektor` i `razlog`. |
| `nazivi`, `kljuc` | Imena koja su kod nas drukčija, npr. `{ "Instrument Sans Variable": "Instrument" }`, i prefiks animacija iz `css:uzora`. |
| `stanja` | Vlastiti niz koraka uz istraživanje: `{ "ime": "...", "koraci": [["klik", "#a"], ["tipka", "Escape"]] }`. `koraciNas` kad su selektori kod nas drukčiji. Uspoređuje se nakon svakog koraka. |
| `probniPodaci` | Ogledna imena, naslovi i datumi iz uzora kojih kod nas ne smije biti: tekst, `{ "selektor" }` na uzoru ili `{ "datoteka" }` (JSON popis). Vrijednost koja se kod nas vidi u bilo kojem stanju je razlika vrste `probni`. Bez polja usporedba nije potpuna. `false` isključuje provjeru (uzor prema samom sebi, ili podaci namjerno isti kao u uzoru), i to piše u završnom retku. |
| `ocekivaniOdgovori` | Neuspjeli odgovori našeg poslužitelja koji su po ugovoru ispravni, npr. 404 dok podatak ne postoji: `metoda`, točna `putanja` s upitom, `status` i `razlog`; sve četvero je obvezno, bez zamjenskih znakova. Sve drugo u konzoli i dalje je razlika, a razlika je i očekivani odgovor koji se nije dogodio. Piše u dokazu. |
| `preskoci` | Kontrole i drugi elementi na koje se ne ide mišem: `selektor` i `razlog`. Piše u dokazu. |
| `sirine`, `teme`, `istrazi`, `granice`, `najmanje`, `vrijeme` | Zadano: 1440, 1250, 1050 i 400; `dark` i `light`; `true`; `{ "kontrola": 500, "dubina": 4, "skupina": 8, "uzorak": 4, "tab": 400, "prelazaka": 400, "pokusaja": 300 }`; 30 vidljivih elemenata; sadašnji trenutak, isti na obje strane. |

Koraci: `klik`, `dvoklik`, `desni`, `mis`, `makni`, `pritisak` (tipka miša ostaje pritisnuta), `otpusti`, `odustani` (miš se makne pa pusti), `misTocno` i `klikTocno` (točka koja pogađa baš taj element), `fokus` (selektor); `upis` (selektor, tekst); `tipkaj` (tekst); `tipka` (npr. `Control+k`); `odaberi` (selektor, redni broj); `kotac` (selektor, px); `povuci` (selektor, dx, dy); `oznaci` (selektor); `velicina` (širina, visina); `vrijeme` (ms); `cekaj` (selektor); `natrag`. Unutar okvira: `#studioOkvir >>> .gumb`.

Zastavice: `--bez-istrazivanja` (samo izgled i zadana stanja, pola minute, izlaz je najbolje 3), `--sirine`, `--teme`, `--stanja`, `--temeljito` (puno istraživanje na svakoj širini i temi), `--poslova 2` (manje memorije), `--sve` (cijeli ispis), `--izvjestaj <mapa>` (cijeli ispis i do 40 slika „uzor, naše, razlika”), `--preglednik chromium|firefox|webkit`, `--bez-izgradnje`, `--svi` (jedan redak po zaslonu; izlaz nije 0 ako je ijedan različit ili nepotpun). Suženo pokretanje (`--sirine`, `--teme`, `--stanja`) nikad nije izlaz 0.

`priprema` i `datoteka` moraju biti u repou ili uz opis.

## Dokaz za PR

Blok između `--- dokaz ---` i `--- kraj dokaza ---` zalijepi u opis PR-a. U njemu su puni commit našeg repoa i nespremljene izmjene, repo i commit uzora, zbroj posluženih datoteka, zbroj opisa, preglednik, opseg i broj razlika. Putanje računala i upiti iz adresa se izostavljaju. Slike iz `--izvjestaj` prikazuju ono što je na zaslonu, pa ih pregledaj prije objave.

## Što radi

1. Na svakoj širini i temi, i uz `prefers-reduced-motion`, uspoređuje elemente, tekst, atribute, položaj i veličinu (0,15 px je zaokruživanje), izračunate stilove s `::before`, `::after`, `::placeholder`, `::marker` i `::backdrop`, `@keyframes` (bez obzira na redoslijed svojstava u kadru, osim kad on mijenja vrijednost) te sliku vidljivog dijela.
2. Na najvećoj širini i na najmanjoj sam nalazi kontrole uzora i na obje strane radi isto: miš, pritisak, klik, čekanje 5 s, Esc, upis, tipke, Tab, prečaci iz skripti uzora, označavanje teksta, klizanje i promjena širine. Mišem ide i na elemente koji nisu kontrole, a pogađa ih pravilo s `:hover` ili `:active` na bilo kojoj strani (npr. `tr:hover td`). Uz Tab uspoređuje i elemente koje fokus mijenja oko sebe (`:focus-within`). Iz svakog novog stanja traži dalje.
3. Nakon svake radnje uspoređuje sve iz prve točke i pokrenute animacije (ime, trajanje, krivulja, odgoda, i one iz skripte), otvorene prozore, fokus, pomak, označeni tekst, adresu, preuzimanja i greške u konzoli.
4. Nađena stanja ponavlja na ostalim širinama i temama.

Vrijeme u stranici stoji i pomiče se samo iz koraka, a slučajni brojevi su isti, pa se ishod ne mijenja od pokretanja do pokretanja.

## Zaslon koji traži prijavu ili podatke

`priprema` je modul koji se izvede prije otvaranja, svaki put kad se zaslon otvara (stotinjak puta), zato mora biti brz i uvijek dati iste podatke:

```js
// Ista zamjena poslužitelja kao u packages/app/e2e: nijedna radnja ne mijenja stvarne podatke.
export default async (page, { sirina, tema, mirno }) => {
  await page.route("**/api/v1/me", (r) => r.fulfill({ json: profil }));
  await page.route("**/api/v1/works/*", (r) => r.fulfill({ json: rad }));
};
```

- Podaci neka budu isti kao u uzoru; inače je svaki tekst razlika.
- Uz pravi lokalni poslužitelj istraživanje klikće i na „Spremi” i „Obriši”, pa se podaci mijenjaju između koraka. Tada upotrijebi `page.route` ili `preskoci`. Nikad ne usmjeravaj na staging ili produkciju.
- Uvodni obilazak i slične prozore koji se otvore sami isključi u `priprema` (npr. `page.addInitScript` koji upiše isti zapis kao da su već zatvoreni); inače prekrivaju zaslon.
- Prijavu napravi jednom i u modulu zadrži kolačiće: `await page.context().addCookies(kolacici)`.
- Zaslon koji se još nigdje ne prikazuje otvori na maloj stranici koja ga samo prikaže, i u nalazu to napiši.

## Preglednik

Obje strane uvijek otvara isti preglednik, zadano Chromium. Redom: `UZOR_PREGLEDNIK` (putanja izvršne datoteke traženog preglednika), preglednik koji je preuzeo Playwright, instalirani Chrome, pa Edge. Testovi koji ga trebaju su u `pnpm test:uzor-usporedba` i bez njega padaju; ostali su u `pnpm test:helpers`.

## Granice

- Jednako znači: jednako u izmjerenim stanjima. Zadnji redci ispisa kažu koliko je kontrola ispitano i koje se funkcije uzora nisu izvele.
- Od popisa s više od 8 jednakih redaka potpuno se ispituju 4, a ostali samo jednim klikom; ono što oni otvore dalje se ne istražuje. Ista kontrola (isti tekst i isto mjesto) ispituje se u prvom stanju u kojem se pojavi, a ne u svakoj kombinaciji s drugima.
- Miš iznad kontrola i elemenata s pravilom `:hover` ili `:active`, i pritisak na njih, uspoređuju se na svim širinama i temama, u početnom i u nađenim stanjima. Upis, tipke, Tab, povlačenje i klizanje ispituju se samo na dvije kombinacije, zadano 1440 tamno i 400 svijetlo; sve na svima ispituje `--temeljito`.
- Kad radnju sluša `document`, `window` ili okvir oko elemenata, klik i prelazak pokušavaju se na po jednom elementu svakog oblika koji nije kontrola (oznaka, klase, roditelj, imena `data-*`); reagira li novim stanjem, isto se pokuša i na svakom drugom takvom elementu. Prelazak i klik kreću svaki iz istog stanja, pa se klik pokuša i kad prelazak već promijeni zaslon. Element koji reagira samo na određen podatak (npr. samo treći redak) nalazi se tek ako reagira i onaj prvi.
- Ne pokušavaju se `dblclick`, `contextmenu` i `mouseout` koje sluša `document`, slušač na okviru s najviše 60 znakova teksta ni elementi unutar SVG-a. `mouseenter` koji skripta veže na sam gumb ispituje se samo na dvije istražene kombinacije.
- I od elemenata koje mijenja miš, a nisu kontrole: kad ih je više od 8 istog oblika i s istim pravilima, ispituju se 4, u prvom stanju u kojem se pojave. Ispis kaže koliko ih je izostavljeno. Pritisak se kod dugih popisa kontrola ne ispituje na svakom retku.
- Kontrola koja je ispitana dok je bila vidljiva, a u drugom stanju ostane skrivena s drugim podatkom, ne ispituje se s njim; ispis kaže koliko ih je.
- Do stanja do kojih se dolazi samo određenim nizom radnji ili podatkom (npr. određena riječ u pretrazi) istraživanje ne dolazi. Navedi ih u `stanja`.
- Vremenski tijek mjeri se nakon 0,6 s i nakon još 5 s. Zaustavni kadrovi usred animacije se ne uspoređuju, nego njezino ime, trajanje, krivulja, odgoda i kadrovi.
- Klase, `id` i `data-*` se ne uspoređuju. Mjere se njihov izgled i ponašanje.
- Radnja koja napusti zaslon uspoređuje se samo po tome kamo vodi, a kod preuzimanja samo ime datoteke.
- Stil elemenata koji nisu na zaslonu ne čita se dok se ne prikažu. Ispis na papir, zvuk, dodir i pomagala (čitač zaslona) se ne mjere.
- Ne uspoređuju se: `::selection`, izgled klizača (`::-webkit-scrollbar`), naslov dokumenta, `console.warn`, izgled dok je pritisnuta tipka tipkovnice i prečac koji postoji samo kod nas (tipke se traže u skriptama uzora).
- Slika se uspoređuje samo kad u elementima i stilu nema razlike.
- Nastavnički Studio (`studio-nastavnik`) nema potpunu usporedbu ni sa samim sobom, pa nalaz za njega provjeri ručno:
  - Tri razlike u pokretu javile su se i kad su obje strane ista datoteka: `lit-ribbon` na `path` (1250, svijetla, „Spremi vezu”) i par `background-color` na `button.d-btn.quiet` (400, tamna, „Uloga odlomka” pa „Pitanje”). Uzrok nije utvrđen. Takav nalaz ponovi prije nego što ga popravljaš.
  - Kontrola ima više od zadane granice od 500, pa je izlaz 3 dok se ne podigne `granice.kontrola`. Puna proba traje oko dva sata.
  - Oznake „Metoda”, „Uzorak”, „Nalaz” i „Ograničenje” u „Matrici literature” miš ne može dohvatiti, pa ostaju neizmjerene.
- Firefox i WebKit nisu isprobani, samo odabir preglednika. U njima se ne mjeri koje su funkcije uzora izvedene.
- Podatak zapisan u slici ili platnu provjera probnih podataka ne vidi, a ni onaj koji nije na popisu.
- Ne pokriva stanja kojih u uzoru nema (prazno, učitavanje, greška, vrlo duga imena, bez mreže).
