# R-60. Kada se vremena zabilježenog kraja i primitka ne slažu

U primjeru je uređaj zabilježio kraj odsječka u 06:58, a poslužitelj primitak u 06:56. U retku „Kada” uz oba vremena sada piše „Vrijeme je nesigurno. Prema prikazanim vremenima poslužitelj je primio odsječak prije njegova zabilježenog kraja.” Prikaz ne utvrđuje razlog razlike.

Oznaka se temelji na usporedbi dviju valjanih minuta u UTC-u. Razlikuje dva pojavljivanja istog lokalnog vremena pri jesenskom prelasku na zimsko računanje vremena. Kada su minute jednake ili podatak nedostaje, izostaje ova tvrdnja. Naknadni primitak i dalje označuje samo poslužitelj.

## Usporedba

Chromium je otvorio oba prikaza s istom promjenom u pripremljenom odgovoru. U primjeru nije označen naknadni primitak. U cijeloj ljusci otvorena je rubrika „Pet pitanja o ovoj promjeni”. Svaki par snimljen je uz gustoću 2×. Širina i visina u tablici mjerene su u CSS pikselima.

| Širina | Tema | Pogled | Veličina i debljina slova | Visina odlomka prije i poslije | Snimke |
|---|---|---|---|---|---|
| 360 | svijetla | student | 15px / 400 | 87 / 195,8 | [prije](prije-360-student-light.png) i [poslije](poslije-360-student-light.png) |
| 360 | svijetla | nastavnik | 15px / 400 | 87 / 195,8 | [prije](prije-360-teacher-light.png) i [poslije](poslije-360-teacher-light.png) |
| 360 | tamna | student | 15px / 400 | 87 / 195,8 | [prije](prije-360-student-dark.png) i [poslije](poslije-360-student-dark.png) |
| 360 | tamna | nastavnik | 15px / 400 | 87 / 195,8 | [prije](prije-360-teacher-dark.png) i [poslije](poslije-360-teacher-dark.png) |
| 390 | svijetla | student | 15px / 400 | 87 / 152,2 | [prije](prije-390-student-light.png) i [poslije](poslije-390-student-light.png) |
| 390 | tamna | nastavnik | 15px / 400 | 87 / 152,2 | [prije](prije-390-teacher-dark.png) i [poslije](poslije-390-teacher-dark.png) |
| 400 | svijetla | student | 15px / 400 | 87 / 152,2 | [prije](prije-400-student-light.png) i [poslije](poslije-400-student-light.png) |
| 400 | tamna | nastavnik | 15px / 400 | 87 / 152,2 | [prije](prije-400-teacher-dark.png) i [poslije](poslije-400-teacher-dark.png) |
| 1050 | svijetla | student | 15px / 400 | 43,5 / 87 | [prije](prije-1050-student-light.png) i [poslije](poslije-1050-student-light.png) |
| 1050 | tamna | nastavnik | 15px / 400 | 43,5 / 87 | [prije](prije-1050-teacher-dark.png) i [poslije](poslije-1050-teacher-dark.png) |
| 1250 | svijetla | student | 15px / 400 | 43,5 / 87 | [prije](prije-1250-student-light.png) i [poslije](poslije-1250-student-light.png) |
| 1250 | tamna | nastavnik | 15px / 400 | 43,5 / 87 | [prije](prije-1250-teacher-dark.png) i [poslije](poslije-1250-teacher-dark.png) |
| 1440 | svijetla | student | 15px / 400 | 43,5 / 65,2 | [prije](prije-1440-student-light.png) i [poslije](poslije-1440-student-light.png) |
| 1440 | tamna | nastavnik | 15px / 400 | 43,5 / 65,2 | [prije](prije-1440-teacher-dark.png) i [poslije](poslije-1440-teacher-dark.png) |

## Podudarnost s uzorkom

U istom prikazu uspoređeni su susjedni odlomak o događaju i odlomak o vremenu. Dodatna rečenica prelama se unutar postojećeg stupca.

| Svojstvo | Odlomak o događaju | Odlomak o vremenu |
|---|---|---|
| Pismo | Ductura UI | Ductura UI |
| Veličina i debljina | 15 px, 400 | 15 px, 400 |
| Prored | 21,75 px | 21,75 px |
| Boja u svijetloj temi | #242422 | #242422 |
| Boja u tamnoj temi | #faf9f5 | #faf9f5 |

Snimke dolaze iz zajedničkih izgradnji JXstEkUx-aXsTkOyu62bJ i xdpZJjhped2Qp1vt1Xc-l. U njima su i promjene drugih zadataka. Ovdje se uspoređuje samo prikaz vremena. Navedene poruke ne mijenjaju zapis, redoslijed koraka ni način na koji poslužitelj označava naknadni primitak.
