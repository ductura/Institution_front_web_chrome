# Izvor izgleda predanog rada

Datoteke su bajt po bajt iz `ductura/.github` @ `35b3386b2b6656383099b9cffdf5d4da3e7bc539`. Ne uređuju se; zbrojeve provjerava `../izvor.test.ts`.

| Datoteka | Izvor u `prototipovi/` |
|---|---|
| `style.css` | `editor-nastavnik-predano/dist/style.css` |
| `reader.css` | `editor-nastavnik-predano/dist/predaja/reader.css` |
| `student.css` | `editor-student-predano/predaja/student.css` (bez crteža, kartica i crte uz citat; vrijedi i za nastavnika) |

- Izvornici se ne učitavaju na zaslon. Zaslon učitava inačicu ograničenu na predani rad.
- `workshop.css` nije ovdje jer ga ekran predanog rada (`dist/predaja/index.html`) ne učitava.
- Fontovi, crtež i ogledni podaci nisu kopirani. Instrument Sans i Newsreader (OFL) aplikacija već ima.
