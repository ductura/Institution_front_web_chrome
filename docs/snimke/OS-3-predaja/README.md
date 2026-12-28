# Predaja tablice u četvrtom koraku

Prije izmjene student je mogao samo ponoviti neuspjelo čitanje teksta. Sada može provjeriti rok, verziju tablice i broj listova, ispunjenih ćelija i formula. Odabir „Predaj rad” otvara zasebnu potvrdu za tu verziju. Enter otvara dijalog, a Esc ga zatvara bez predaje i vraća fokus na gumb.

Uzor je [četvrti korak za prezentaciju](../../../packages/app/src/host/slides/submit/SlidesSubmit.tsx). Prikazi koriste iste komponente FlowStep, FlowNote, TimeLeft, Fact, FlowFoot i Dialog. Primjer je izmišljena tablica s A1 = 8 i formulom =A1*2 u B1. Usporedba u Chromiumu ima zadano vrijeme i isti sadržaj u obje teme. Visina je 900 px. Sve dimenzije u tablici su u CSS pikselima.

| Širina | Tema | Visina sadržaja prije → poslije | Gumb predaje | Dijalog | Snimke |
|---|---|---|---|---|---|
| 1440 | svijetla | 269.8 → 499.4 | 94.6 × 44.0 | 480.0 × 175.8 | [prije](prije/1440-light.png) [poslije](poslije/1440-light.png) [potvrdi](potvrdi/1440-light.png) |
| 1440 | tamna | 269.8 → 499.4 | 94.6 × 44.0 | 480.0 × 175.8 | [prije](prije/1440-dark.png) [poslije](poslije/1440-dark.png) [potvrdi](potvrdi/1440-dark.png) |
| 1250 | svijetla | 269.8 → 499.4 | 94.6 × 44.0 | 480.0 × 175.8 | [prije](prije/1250-light.png) [poslije](poslije/1250-light.png) [potvrdi](potvrdi/1250-light.png) |
| 1250 | tamna | 269.8 → 499.4 | 94.6 × 44.0 | 480.0 × 175.8 | [prije](prije/1250-dark.png) [poslije](poslije/1250-dark.png) [potvrdi](potvrdi/1250-dark.png) |
| 1050 | svijetla | 269.8 → 499.4 | 94.6 × 44.0 | 480.0 × 175.8 | [prije](prije/1050-light.png) [poslije](poslije/1050-light.png) [potvrdi](potvrdi/1050-light.png) |
| 1050 | tamna | 269.8 → 499.4 | 94.6 × 44.0 | 480.0 × 175.8 | [prije](prije/1050-dark.png) [poslije](poslije/1050-dark.png) [potvrdi](potvrdi/1050-dark.png) |
| 400 | svijetla | 303.6 → 490.0 | 190.0 × 44.0 | 368.0 × 227.8 | [prije](prije/400-light.png) [poslije](poslije/400-light.png) [potvrdi](potvrdi/400-light.png) |
| 400 | tamna | 303.6 → 490.0 | 190.0 × 44.0 | 368.0 × 227.8 | [prije](prije/400-dark.png) [poslije](poslije/400-dark.png) [potvrdi](potvrdi/400-dark.png) |
| 390 | svijetla | 319.2 → 505.6 | 185.0 × 44.0 | 358.0 × 248.0 | [prije](prije/390-light.png) [poslije](poslije/390-light.png) [potvrdi](potvrdi/390-light.png) |
| 390 | tamna | 319.2 → 505.6 | 185.0 × 44.0 | 358.0 × 248.0 | [prije](prije/390-dark.png) [poslije](poslije/390-dark.png) [potvrdi](potvrdi/390-dark.png) |
| 360 | svijetla | 319.2 → 505.6 | 170.0 × 44.0 | 328.0 × 268.2 | [prije](prije/360-light.png) [poslije](poslije/360-light.png) [potvrdi](potvrdi/360-light.png) |
| 360 | tamna | 319.2 → 505.6 | 170.0 × 44.0 | 328.0 × 268.2 | [prije](prije/360-dark.png) [poslije](poslije/360-dark.png) [potvrdi](potvrdi/360-dark.png) |

## Izračunati stilovi

| Dio | Tema | Veličina pisma | Visina retka | Tekst | Pozadina |
|---|---|---|---|---|---|
| Naslov prije i poslije | svijetla | 22px | 24.64px | rgb(36, 36, 34) | rgba(0, 0, 0, 0) |
| Naslov prije i poslije | tamna | 22px | 24.64px | rgb(250, 249, 245) | rgba(0, 0, 0, 0) |
| Sadržaj prije i poslije | svijetla | 13.5px | 20.25px | rgb(36, 36, 34) | rgba(0, 0, 0, 0) |
| Sadržaj prije i poslije | tamna | 13.5px | 20.25px | rgb(250, 249, 245) | rgba(0, 0, 0, 0) |
| Pokušaj ponovno | svijetla | 15px | 19.5px | rgb(36, 36, 34) | rgba(0, 0, 0, 0) |
| Pokušaj ponovno | tamna | 15px | 19.5px | rgb(250, 249, 245) | rgba(0, 0, 0, 0) |
| Predaj rad | svijetla | 13.5px | 14.85px | rgb(247, 243, 234) | rgb(42, 40, 34) |
| Predaj rad | tamna | 13.5px | 14.85px | rgb(36, 36, 34) | rgb(200, 170, 110) |
| Potvrda | svijetla | 13.5px | 20.25px | rgb(36, 36, 34) | color(srgb 0.980392 0.976471 0.964706 / 0.88) |
| Potvrda | tamna | 13.5px | 20.25px | rgb(250, 249, 245) | color(srgb 0.0823529 0.0823529 0.0784314 / 0.82) |

Nije izmjeren vodoravni preljev. U 24 provjere axe za novu stranicu i potvrdu nije bilo nalaza. [Testovi u pregledniku](../../../packages/app/e2e/sheet-submit.spec.ts) obuhvaćaju i promjenu verzije te otvoren uređivač u drugoj kartici.
