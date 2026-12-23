# Kopija uzora

Donosi cijeli zaslon prototipa (oznake, stil, skripte, ikone, slike, fontove) s prikovanog commita,
bez prepisivanja, i ispisuje što čovjek mora spojiti sa stvarnim podacima.

```bash
pnpm uzor:kopiraj --pocetak <zaslon> --izvor <repo>@<puni commit> --stranica <putanja u tom repou>
pnpm uzor:kopiraj <zaslon>               # dohvati, složi izlaze i spajanje.txt
pnpm uzor:kopiraj --dopuni <zaslon>      # u opis upiši prazna mjesta za sve što čeka odluku
pnpm uzor:kopiraj --pokreni <zaslon>     # otvori uzor i kopiju u Chromiumu i usporedi ih
pnpm uzor:kopiraj --provjeri [zaslon]    # ništa ne piše; bez imena provjerava sve zaslone, a pada ako nema nijednog
```

Izvor je GitHub (token u `GH_TOKEN`; iza posrednika `NODE_USE_ENV_PROXY=1`) ili lokalni klon: `--klon <mapa>`,
`--klon <repo>=<mapa>` (može više puta) ili `UZOR_KLON`. Iz klona se čitaju git objekti točnog commita, ne radna
mapa. Commit iz ovog repoa čita se iz njega samog. `--korijen <mapa>` radi probu izvan repoa.

## Tijek

1. `--pocetak` obiđe stranicu (oznake, stil, skripte, okviri), upiše koje datoteke treba i ispiše **sve** odluke
   odjednom. Razlozi i odluke ostaju prazni (`"razlog": ""`, `"fontovi": null`) i dok su prazni, provjera pada.
   Alat sam upisuje samo zamjene `document.documentElement` i `document.body` elementima ograde, jer slijede iz ograde.
2. Popuni opis i pokreni kopiranje. Dok neka odluka nedostaje, ništa se ne upisuje.
3. Podatke zaštiti kroz `izmjene`, ostalo objasni u `objasnjeno`; `--dopuni` dopisuje nova prazna mjesta.
4. `--pokreni` mora biti „u redu”; izgled u aplikaciji provjerava `pnpm uzor:usporedi`.

Još za `--pocetak`: `--u <mapa>` (odredište, zadano `packages/app/public/uzor/<zaslon>`), `--samostalno` (cijela
stranica za `<iframe>` ili zasebnu adresu: bez ograde i bez zamjena), `--gradnja <json>` (niže).

## Opis zaslona: `docs/uzori/<zaslon>/uzor.json`

```json
{
  "izvor": {
    "repo": "ductura/.github",
    "commit": "35b3386b2b6656383099b9cffdf5d4da3e7bc539",
    "mapa": "prototipovi/editor-nastavnik-predano/dist",
    "zbrojevi": "prototipovi/editor-nastavnik-predano/SHA256SUMS.txt"
  },
  "datoteke": [
    { "iz": ".", "u": "packages/app/public/uzor/nastavnik" },
    { "iz": "studio/source-assets", "u": "packages/app/public/uzor/nastavnik/studio/source-assets",
      "analiza": false, "razlog": "tuđa biblioteka PDF.js" }
  ],
  "kontekst": [],
  "css": { "korijen": ".np-uzor", "kljuc": "np", "upozorenja": {} },
  "izmjene": [
    { "datoteka": "ui.js", "trazi": "+student+", "zamijeni": "+esc(student)+", "broj": 1,
      "razlog": "ime dolazi iz baze" }
  ],
  "objasnjeno": [
    { "datoteka": "ui.js", "izraz": "i", "broj": 2, "razlog": "redni broj iz našeg koda" }
  ]
}
```

| Polje | Značenje |
|---|---|
| `izvor` | repo, puni commit, mapa; `zbrojevi` (neobavezno) je popis SHA256SUMS za usporedbu |
| `bezKontrola` | `{ "stranica.html": "razlog" }` za stranicu na kojoj nema što kliknuti; bez njega `--pokreni` s nula klikova nije prolaz |
| `izvor.gradnja` | prototip koji u repou nije složen (niže) |
| `stranice` | HTML stranice od kojih počinje provjera da ništa ne nedostaje; bez polja su to sve HTML datoteke |
| `datoteke` | `iz` je datoteka ili mapa (`.` je cijela), `u` odredište od korijena repoa. Bez `u` datoteka se samo čuva i analizira. Točnije pravilo pobjeđuje širu mapu. `analiza: false` traži `razlog` |
| `datoteke[].izdvoji` | umetnute `<script>`, `<style>` i base64 `data:` postaju datoteke pokraj stranice, istog sadržaja |
| `datoteke[].samoTijelo` | izlaz je sadržaj `<body>` bez skripti; skripte aplikacija učitava istim redom |
| `izostavljeno` | `putanja` i `razlog` za datoteku koju stranica traži, a namjerno je nema |
| `kontekst` | pune putanje u izvornom repou koje zaslon učitava, a ne kopira (npr. tuđi `ui.js` u `student.html`); služe da se prepozna što vraćaju `h`, `btn` i slično |
| `css` | postavke iz [css-uzora](../css-uzora/README.md) za sve CSS datoteke; `datoteke[].css` ih dopunjuje, `false` kopira CSS bez ograde |
| `csp` | `dopusta` (`style`, `data`) i `razlog`, samo za stranicu koju poslužuje vlastita politika; ne mijenja CSP aplikacije |
| `izmjene` | jedini način da se izvornik promijeni na putu u aplikaciju: točan tekst, očekivani broj pojavljivanja i razlog; `zamijeniIz` čita zamjenu iz datoteke u mapi zaslona |
| `zastita` | imena funkcija zaštite koje skripte ne definiraju (npr. uvoz iz aplikacije) |
| `objasnjeno` | pregledani izrazi koji smiju ostati: datoteka, izraz kako piše u `spajanje.txt`, točan broj i razlog |
| `zakljucano`, `sha256` | upisuje alat kod prvog dohvata; ne uređuj |

Novi commit prototipa: promijeni `izvor.commit`, obriši `zakljucano`, `sha256` i mapu `izvornik/`, pa kopiraj.
Razlika hasheva nikad se ne osvježava sama.

U mapi zaslona nastaju `izvornik/` (bajt po bajt, `.gitattributes` ga ne dira) i `spajanje.txt`
(puni popis mjesta spajanja). Izlazi za aplikaciju se ne uređuju rukom.

Datoteka koju stranica traži, a nema je, ili je premještena pa relativna putanja više ne vrijedi, zaustavlja kopiranje.

### Prototip koji treba složiti

`--gradnja` prima JSON koji završi u `izvor.gradnja`. Ulazi se vade s prikovanih commita u privremenu mapu i ondje se
pokrene skripta prototipa, bez varijabli okoline i bez pristupa datotekama izvan te mape (mreža nije zatvorena).
`{izvor}` i imena iz `drugi` u argumentima su putanje tih izvora. Učiteljev Studio (`--stranica
prototipovi/studio-nastavnik/dist/predaja/index.html`):

```json
{
  "skripta": "prototipovi/studio-nastavnik/napravi.cjs",
  "argumenti": ["{web}"],
  "ulazi": ["prototipovi/studio-nastavnik/napravi.cjs", "prototipovi/studio-nastavnik/izvor", "prototipovi/editor-nastavnik-predano/dist"],
  "drugi": { "web": { "repo": "ductura/Institution_front_web_chrome", "commit": "<puni commit>", "ulazi": ["packages/app/public/studio60"] } }
}
```

Predani rad studenta: skripta `prototipovi/editor-student-predano/napravi.cjs`, argument
`{izvor}/prototipovi/editor-nastavnik-predano/dist`, ulazi ta skripta i taj `dist`.

## Ograda i spajanje

U aplikaciji zaslon stoji u dva elementa: `css.korijen` (umjesto `<html>`) i unutar njega `css.tijelo` (umjesto
`<body>`). Na njih idu i atributi koje uzor ima na `<html>` i `<body>` (npr. `data-theme`); početni opis zato ima
`"dokument": []`, pa temu aplikacije treba prenijeti na korijen. Roditelj mora imati punu visinu ako je
`spajanje.txt` navodi. Stil koji skripta gradi sama (`CSSStyleSheet`, `insertRule`) nije u ogradi: popisan je, a
selektoru treba izmjenom dodati korijen, inače slabiji selektor gubi od ograđenog stila.

## Interpolacije u HTML-u

Skripte čita TypeScript parser. Svaki `${…}` i `+` koji ulazi u HTML, adresu (`href`, `src`, `window.open`,
`location`) ili atribut s imenom iz varijable dobiva jednu od oznaka:

- **kroz zaštitu**: funkcija čiji povrat mijenja `<` u `&lt;` (ne po imenu), broj ili doslovni tekst. Ne ispisuje se.
- **nezaštićeno**: parametar, svojstvo, element ili ogledni podatak ide ravno u HTML.
- **provjeri**: parser ne može zaključiti, ili zaštita na tom mjestu ne vrijedi (URL, `on…=`, atribut bez navodnika, `<script>`), ili `postMessage` ide na `'*'`, ili primatelj poruka ne gleda `origin` ni `source`.
- **csp**: politika aplikacije to blokira (`style=` i `on…=` u HTML-u, umetnuti stil i skripte, `data:`, vanjske datoteke, `eval`). `el.style.x = …` je dopušteno.

`--provjeri` pada na svako „nezaštićeno”, „provjeri” i „csp” koje nije u `objasnjeno`. Isto provjerava i test
`provjera.test.mjs` za sve zaslone u repou, pa to vrijedi i u CI-ju.

`spajanje.txt` uz to popisuje globalne varijable, spremište, mrežu, poruke, adrese i putanje te broji što treba ugasiti
pri izlasku (osluškivači na `document`/`window`, mjerači, promatrači, `blob:`).

## Pokretanje

`--pokreni` otvara izvornik i kopiju na 1440 i 400 px, bez CSP-a i s politikom aplikacije, i redom klikne do 60 gumba
(i u okvirima). Pada na novu grešku u konzoli, datoteku koje nema, drukčiji DOM ili kršenje CSP-a. Jednakost slike
samo ispisuje; `--snimke <mapa>` sprema one koje se razlikuju. Preglednik je Playwrightov ili `CHROMIUM_PATH`. Ne radi u CI-ju.

## Što alat ne pokriva

- „Kroz zaštitu” nije dokaz sigurnosti za JavaScript, CSS ili URL unutar HTML-a.
- `el[ime] = …` ocjenjuje se samo kad se vidi da je `el` element (npr. iz `querySelector`); `element.append` čvora se ne ocjenjuje.
- Da primatelj poruka spominje `origin` ili `source` ne znači da ga ispravno provjerava.
- Gašenje osluškivača i mjerača se popisuje; ne provjerava se gasi li ih skripta sama.
- HTML koji gradi biblioteka (`analiza: false`, minificirani kod) se ne gleda.
- Zaštita se prepoznaje po `.replace`/`.replaceAll` lancu; drukčije napisana zaštita ispada „provjeri” ili „nezaštićeno”.
- Putanja koju skripta slaže iz dijelova ne vidi se u provjeri datoteka; vidi je tek `--pokreni`, ako klik dođe do nje.
- `--pokreni` ne tipka, ne vuče, ne ispisuje i ne preuzima; `print` i `window.open` su isključeni.
- CSP se u probi primjenjuje bez `strict-dynamic`, a `frame-ancestors` pušta vlastite okvire.
- Uzor bez HTML stranice (npr. `packages/app/public/ogledni-rad`, čije oznake gradi React) može se kopirati i analizirati ručno napisanim opisom, ali ne i pokrenuti.
- CSS koji css-uzora ne podržava zaustavlja kopiranje tog zaslona (`css: false` za tu datoteku).
- Izvornik spremljen s CRLF ne prolazi postojeći test `gitattributes.test.js`; prototipovi su danas LF.
- Alat ne prevodi oznake u React; izlaz je kopija, a spajanje s podacima radi čovjek.
