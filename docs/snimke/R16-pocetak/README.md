# R-16, početak teksta uz prijavljeni prekid

U snimljenom primjeru preglednik je pri slanju prijavio da dio koraka prije prve zabilježene izmjene nije zaprimljen. Zapis sadrži tekst „Vrt” u prvoj sesiji i dopunu „ u gradu.” u drugoj. Postoji i potvrda prve predaje. Nije poznato je li prije zabilježenog teksta već bilo drugog teksta.

Prije izmjene među ključnim trenucima piše „Prvi tekst (opaženo)”. Nakon izmjene ta tvrdnja izostaje. Gumb „Prva predaja” ostaje dostupan i otvara promjenu 2 od 2 s tekstom „Vrt u gradu.” Pomak unatrag otvara promjenu 1 s tekstom „Vrt” i napomenom o prijavi. Ako je prijava tek prije druge promjene, prvi tekst ostaje među ključnim trenucima. Isto vrijedi kad prijave nema.

## Usporedba

Chromium u studentskoj i nastavničkoj ljusci. Ogledni podaci iz simulacije. U svakom paru prikazan je isti dio stranice usmjeren na potvrđenu prvu predaju. Sve širine i visine u tablici su CSS pikseli. Gustoća snimki je 2×.

| Širina | Tema | Pogled | Veličina i debljina slova | Visina gumba prije i poslije | Snimke |
|---|---|---|---|---|---|
| 360 | svijetla | student | 15,5px / 550 | 56 / 56 | [prije](prije-360-student-light.png) i [poslije](poslije-360-student-light.png) |
| 360 | svijetla | nastavnik | 15,5px / 550 | 56 / 56 | [prije](prije-360-teacher-light.png) i [poslije](poslije-360-teacher-light.png) |
| 360 | tamna | student | 15,5px / 550 | 56 / 56 | [prije](prije-360-student-dark.png) i [poslije](poslije-360-student-dark.png) |
| 360 | tamna | nastavnik | 15,5px / 550 | 56 / 56 | [prije](prije-360-teacher-dark.png) i [poslije](poslije-360-teacher-dark.png) |
| 390 | svijetla | student | 15,5px / 550 | 56 / 56 | [prije](prije-390-student-light.png) i [poslije](poslije-390-student-light.png) |
| 390 | tamna | nastavnik | 15,5px / 550 | 56 / 56 | [prije](prije-390-teacher-dark.png) i [poslije](poslije-390-teacher-dark.png) |
| 400 | svijetla | student | 15,5px / 550 | 56 / 56 | [prije](prije-400-student-light.png) i [poslije](poslije-400-student-light.png) |
| 400 | tamna | nastavnik | 15,5px / 550 | 56 / 56 | [prije](prije-400-teacher-dark.png) i [poslije](poslije-400-teacher-dark.png) |
| 1050 | svijetla | student | 15,5px / 550 | 56 / 56 | [prije](prije-1050-student-light.png) i [poslije](poslije-1050-student-light.png) |
| 1050 | tamna | nastavnik | 15,5px / 550 | 56 / 56 | [prije](prije-1050-teacher-dark.png) i [poslije](poslije-1050-teacher-dark.png) |
| 1250 | svijetla | student | 15,5px / 550 | 56 / 56 | [prije](prije-1250-student-light.png) i [poslije](poslije-1250-student-light.png) |
| 1250 | tamna | nastavnik | 15,5px / 550 | 56 / 56 | [prije](prije-1250-teacher-dark.png) i [poslije](poslije-1250-teacher-dark.png) |
| 1440 | svijetla | student | 15,5px / 550 | 56 / 56 | [prije](prije-1440-student-light.png) i [poslije](poslije-1440-student-light.png) |
| 1440 | tamna | nastavnik | 15,5px / 550 | 56 / 56 | [prije](prije-1440-teacher-dark.png) i [poslije](poslije-1440-teacher-dark.png) |

## Podudarnost s uzorkom

| Svojstvo | Postojeći uzorak u Milestones.module.css | Izmjereno u svim parovima |
|---|---|---|
| Pismo gumba | var(--ff-ui) | Ductura UI, sans-serif |
| Veličina i debljina slova | 15,5 px i 550 | 15,5 px i 550 |
| Prored | 1,4 | 21,7 px |
| Najmanja visina i unutarnji razmak | 56 px i 9 px okomito, 0 vodoravno | 56 px i 9 px okomito, 0 vodoravno |
| Boja teksta | var(--ink) | #242422 svijetla tema i #faf9f5 tamna tema |
| Širina | 100 % | Jednaka u svakom paru, bez vodoravnog prelijevanja |

Uspoređene su zajedničke izgradnje val78 (5qv-Gu2akUkvCbiteL1tw) i val80 (4AvyvaVLIgGsltlviDLhM). Sadrže i druge izmjene. Provjerena je jednakost komponente popisa, njezinih stilova i poruka, stranice reprodukcije i pomoćnog modula za simulirane odgovore. Promjena u popisu nastaje pri odabiru događaja za prikaz. Položaj sadržaja iznad i ispod popisa ovisi o broju redaka.
