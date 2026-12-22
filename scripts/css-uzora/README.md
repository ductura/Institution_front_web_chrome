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
