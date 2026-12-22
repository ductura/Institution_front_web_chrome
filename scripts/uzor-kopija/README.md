# Kopija uzora

Donosi cijeli zaslon prototipa (oznake, stil, skripte, ikone, slike, fontove) s prikovanog commita,
bez prepisivanja, i ispisuje što čovjek mora spojiti sa stvarnim podacima.

```bash
pnpm uzor:kopiraj <zaslon>                  # dohvati s GitHuba
pnpm uzor:kopiraj <zaslon> --klon <mapa>    # iz lokalnog klona (ili varijabla UZOR_KLON)
pnpm uzor:kopiraj --provjeri [zaslon]       # ništa ne piše; bez imena provjerava sve zaslone
```

Iz klona se čitaju git objekti točnog commita, ne radna mapa, pa `core.autocrlf` ne mijenja bajtove.
Klon mora imati taj commit. `--korijen <mapa>` radi probu izvan repoa (opis je tada u `<mapa>/docs/uzori/`).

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
| `datoteke` | `iz` je datoteka ili mapa (`.` je cijela), `u` odredište od korijena repoa. Bez `u` datoteka se samo čuva i analizira. Točnije pravilo pobjeđuje širu mapu. `analiza: false` traži `razlog` |
| `kontekst` | pune putanje u izvornom repou koje zaslon učitava, a ne kopira (npr. tuđi `ui.js` u `student.html`); služe da se prepozna što vraćaju `h`, `btn` i slično |
| `css` | postavke iz [css-uzora](../css-uzora/README.md) za sve CSS datoteke; `datoteke[].css` ih dopunjuje, `false` kopira CSS bez ograde |
| `izmjene` | jedini način da se izvornik promijeni na putu u aplikaciju: točan tekst, očekivani broj pojavljivanja i razlog; `zamijeniIz` čita zamjenu iz datoteke u mapi zaslona |
| `zastita` | imena funkcija zaštite koje skripte ne definiraju (npr. uvoz iz aplikacije) |
| `objasnjeno` | pregledani izrazi koji smiju ostati: datoteka, izraz kako piše u `spajanje.txt`, točan broj i razlog |
| `zakljucano`, `sha256` | upisuje alat kod prvog dohvata; ne uređuj |

Novi commit prototipa: promijeni `izvor.commit`, obriši `zakljucano`, `sha256` i mapu `izvornik/`, pa kopiraj.
Razlika hasheva nikad se ne osvježava sama.

U mapi zaslona nastaju `izvornik/` (bajt po bajt, `.gitattributes` ga ne dira) i `spajanje.txt`
(puni popis mjesta spajanja). Izlazi za aplikaciju se ne uređuju rukom.

## Interpolacije u HTML-u

Skripte čita TypeScript parser. Svaki `${…}` i `+` koji ulazi u HTML dobiva jednu od oznaka:

- **kroz zaštitu**: funkcija čiji povrat mijenja `<` u `&lt;` (ne po imenu), broj ili doslovni tekst. Ne ispisuje se.
- **nezaštićeno**: parametar, svojstvo, element ili ogledni podatak ide ravno u HTML.
- **provjeri**: parser ne može zaključiti, ili zaštita na tom mjestu ne vrijedi (URL, `on…=`, atribut bez navodnika, `<script>`).

`--provjeri` pada na svako „nezaštićeno” i „provjeri” koje nije u `objasnjeno`. Isto provjerava i test
`provjera.test.mjs` za sve zaslone u repou, pa to vrijedi i u CI-ju.

## Što alat ne pokriva

- „Kroz zaštitu” nije dokaz sigurnosti za JavaScript, CSS ili URL unutar HTML-a.
- DOM bez teksta (`el.href = podatak`, `el.src = …`) samo se popisuje kao mjesto spajanja, ne ocjenjuje se.
- `element.append`, `setAttribute` s imenom iz varijable, `el[svojstvo] = …`, `postMessage` i obrada poruka se ne ocjenjuju.
- HTML koji gradi biblioteka (`analiza: false`, minificirani kod) se ne gleda.
- Zaštita se prepoznaje po `.replace`/`.replaceAll` lancu; drukčije napisana zaštita ispada „provjeri” ili „nezaštićeno”.
- CSS koji css-uzora ne podržava zaustavlja kopiranje tog zaslona (`css: false` za tu datoteku).
- Izvornik spremljen s CRLF ne prolazi postojeći test `gitattributes.test.js`; prototipovi su danas LF.
- Alat ne prevodi oznake u React; izlaz je kopija, a spajanje s podacima radi čovjek.
