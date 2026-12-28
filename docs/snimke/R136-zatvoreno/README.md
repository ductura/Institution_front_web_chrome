# R-136 · Zatvorena pitanja u pripremi razgovora

U nastavnikovu prikazu N-14 zatvorena pitanja sada uz izvorni tekst prikazuju vrijeme zatvaranja, zabilježeni odgovor o grešci sustava i razlog. Gumb „Ukloni” ostaje samo uz otvoreno pitanje koje je dodao nastavnik koji čita stranicu. Stupac „Radnja” na telefonu više ne označava praznu ćeliju riječju „Ukloni”.

Isti ogledni razgovor sadrži dva zatvorena pitanja i jedno otvoreno. Odabrani primjeri pokrivaju oba odgovora o grešci sustava. Podaci su izmišljeni. Pri provjeri nije poslan poziv, uklonjeno pitanje ni izmijenjen razgovor.

## Snimke i mjere

Uzor je postojeća nastavnikova tablica N-14 u ljusci aplikacije. Usporedba u Chromiumu, gustoća 2×, mjere u CSS pikselima. Prije je prikazana inačica s istim izvornim prikazom N-14 kao na 120472d9, poslije 79371dd6.

| Širina | Tema | Prije | Poslije | Širina ćelije pitanja prije → poslije | Visina prvoga retka prije → poslije | Visina tablice prije → poslije |
| ---: | --- | --- | --- | ---: | ---: | ---: |
| 1440 | tamna | [snimka](prije/1440-dark.png) | [snimka](poslije/1440-dark.png) | 335.62 → 500.56 | 60.5 → 101.25 | 214.25 → 319.5 |
| 1440 | svijetla | [snimka](prije/1440-light.png) | [snimka](poslije/1440-light.png) | 335.62 → 500.56 | 60.5 → 101.25 | 214.25 → 319.5 |
| 1250 | tamna | [snimka](prije/1250-dark.png) | [snimka](poslije/1250-dark.png) | 335.62 → 500.56 | 60.5 → 101.25 | 214.25 → 319.5 |
| 1250 | svijetla | [snimka](prije/1250-light.png) | [snimka](poslije/1250-light.png) | 335.62 → 500.56 | 60.5 → 101.25 | 214.25 → 319.5 |
| 1050 | tamna | [snimka](prije/1050-dark.png) | [snimka](poslije/1050-dark.png) | 335.62 → 500.56 | 60.5 → 101.25 | 214.25 → 319.5 |
| 1050 | svijetla | [snimka](prije/1050-light.png) | [snimka](poslije/1050-light.png) | 335.62 → 500.56 | 60.5 → 101.25 | 214.25 → 319.5 |
| 400 | tamna | [snimka](prije/400-dark.png) | [snimka](poslije/400-dark.png) | 368 → 368 | 240 → 280.75 | 737.25 → 862.75 |
| 400 | svijetla | [snimka](prije/400-light.png) | [snimka](poslije/400-light.png) | 368 → 368 | 240 → 280.75 | 737.25 → 862.75 |
| 390 | tamna | [snimka](prije/390-dark.png) | [snimka](poslije/390-dark.png) | 358 → 358 | 240 → 280.75 | 737.25 → 862.75 |
| 390 | svijetla | [snimka](prije/390-light.png) | [snimka](poslije/390-light.png) | 358 → 358 | 240 → 280.75 | 737.25 → 862.75 |

Izračunati stilovi odgovarajućih ćelija prije i poslije jednaki su. Više redaka izravno slijedi iz prikaza pohranjenog razloga i stanja.

| Širina | Tema | Pismo | Veličina | Debljina | Visina retka | Unutarnji razmak | Boja teksta |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1440 | tamna | "Ductura UI" | 13.5px | 400 | 20.25px | 8px 12px | rgb(244, 242, 236) |
| 1440 | svijetla | "Ductura UI" | 13.5px | 400 | 20.25px | 8px 12px | rgb(36, 36, 34) |
| 1250 | tamna | "Ductura UI" | 13.5px | 400 | 20.25px | 8px 12px | rgb(244, 242, 236) |
| 1250 | svijetla | "Ductura UI" | 13.5px | 400 | 20.25px | 8px 12px | rgb(36, 36, 34) |
| 1050 | tamna | "Ductura UI" | 13.5px | 400 | 20.25px | 8px 12px | rgb(244, 242, 236) |
| 1050 | svijetla | "Ductura UI" | 13.5px | 400 | 20.25px | 8px 12px | rgb(36, 36, 34) |
| 400 | tamna | "Ductura UI" | 13.5px | 400 | 20.25px | 8px 0px | rgb(244, 242, 236) |
| 400 | svijetla | "Ductura UI" | 13.5px | 400 | 20.25px | 8px 0px | rgb(36, 36, 34) |
| 390 | tamna | "Ductura UI" | 13.5px | 400 | 20.25px | 8px 0px | rgb(244, 242, 236) |
| 390 | svijetla | "Ductura UI" | 13.5px | 400 | 20.25px | 8px 0px | rgb(36, 36, 34) |

Na snimljenim širinama nema vodoravnog preljeva stranice ni nalaza provjere axe. Klik na dodavanje općeg pitanja otvara obrazac. Esc ostavlja obrazac u stranici, a Enter na gumbu „Odustani” zatvara ga bez slanja. Kontrola je ponovljena prije i poslije.

Promjena pokriva čitanje postojećeg zatvaranja iz odgovora o pripremi razgovora. Dodjela vlasnika, rok, izbor razloga, zatvaranje novog pitanja i izvoz nisu dio ovog zahvata.
