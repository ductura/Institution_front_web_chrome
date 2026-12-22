# Izvor izgleda predanog rada

Datoteke su bajt po bajt iz `ductura/.github` @ `35b3386b2b6656383099b9cffdf5d4da3e7bc539`. Ne uređuju se; zbrojeve i svježinu prikazane inačice provjeravaju `scripts/css-uzora/ogradi.test.mjs` i `izvor.test.ts`; opisi su u `packages/app/src/host/submitted/uzor/`.

| Datoteka | Izvor u `prototipovi/` |
|---|---|
| `style.css` | `editor-nastavnik-predano/dist/style.css` |
| `reader.css` | `editor-nastavnik-predano/dist/predaja/reader.css` |
| `student.css` | `editor-student-predano/predaja/student.css` (bez crteža, kartica i crte uz citat; vrijedi i za nastavnika) |

- Izvornici se ne učitavaju na zaslon. Zaslon učitava inačicu ograničenu na `[data-predani-rad]`; ona je u `packages/app` i prolazi sve provjere.
- `workshop.css` nije ovdje jer ga ekran predanog rada (`dist/predaja/index.html`) ne učitava.
- Fontovi, crtež i ogledni podaci nisu kopirani. Instrument Sans i Newsreader (OFL) aplikacija već ima.

## Dogovorene razlike na zaslonu

Obojena lijeva crta ne ide na zaslon (`crta-lint`; odluka orkestratora, Ductus #2077, c.7967320133). Pozadina i razmaci ostaju kao u uzoru.

| Dio | U uzoru | Kod nas |
|---|---|---|
| Citat (`.fr-quote`) | zlatna crta 2 px | bez crte, kurziv, kao u `student.css` |
| Istaknuti odlomak (`.paragraph.spotlight:before`, `.paragraph.comp-here:before`) | crta 3 px | bez crte |
| Reproducirani odlomak (`.playing-para`) | crta 3 px | bez crte |
| `.stacked p` | crvenkasta crta 2 px | bez crte |
