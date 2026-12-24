# Selidba u `host/shared` (G3): tablica razlika u izgledu

Uspoređeni su web `main` @ `eacfb50dd` s web#2981 @ `92bae1d37` (`prije/`) i ista osnova sa selidbom `provenance`, `paragraph-origin` i `n09/entry` (`poslije/`), s istim izmišljenim podacima. Svaka mapa ima 48 snimaka: šest prizora na 1440, 1250, 1050 i 400 px, u svijetloj i tamnoj temi. Ime je `<prizor>-<širina>-<tema>.png`. Mapa `prije-ponovljeno/` je drugi krug iste osnove, samo za dva prizora sažetka (16 snimaka).

Selidba nema namjernih vidljivih promjena.

| Prizor | Razlika | Uzrok |
| --- | --- | --- |
| `1-nastavnik-pregled`, `3-student-uz-predaju`, `4-student-podrijetlo`, `5-ustanova-pragovi` | nema, svih 32 para istovjetno je bajt po bajt | |
| `2-nastavnik-sazetak` | 4 od 8 parova: 1050 obje teme, 1250 tamna, 1440 svijetla | sitan pomak ruba i teksta u popisu pravila, vidi niže |
| `6-nastavnik-sazetak-pragovi` | 5 od 8 parova: 1250 i 1440 obje teme, 400 svijetla | isto |

Pregledana su tri para (`2-…-1050-tamna`, `2-…-1250-tamna`, `6-…-400-svijetla`): tekst je isti, a pomak je oko jedan piksel snimke. Dva kruga iste osnove razlikuju se na isti način u 6 od 16 snimaka, pa ga pripisujemo zaokruživanju pri snimanju, a ne selidbi. Za 7 od 9 parova područje iste veličine s istim brojem piksela pojavljuje se i između dva kruga osnove, ponegdje na drugoj širini ili temi. Za `2-…-1050-tamna` i `6-…-400-svijetla` takvog para nema.

Snimke su nastale prije CSS popravka ARH-S8c (`claude/arh-s8c-css-popravak`), pa njegov učinak ovdje nije prikazan. On mijenja razmake na karticama nastavnika i redak o vremenu predaje; među zaslonima koji koriste te kartice je i `1-nastavnik-pregled`.
