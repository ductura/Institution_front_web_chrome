# R-54, podrijetlo teksta pri prekidu zapisa

U ovom oglednom primjeru student upiše „Uvod”, izbriše riječ i unese „Uvod!”. Preglednik prijavi da dio koraka prije brisanja nije zaprimljen. Zapis prikazuje sve tri poznate promjene. Nije moguće pouzdano pratiti podrijetlo riječi kroz taj prekid.

Prije izmjene oba su pogleda nudila „Ono što je ostalo u radu” i „Ono što je odbačeno”. Nakon izmjene u primjeru s prijavom izostaju ta dva izbora. „Cijeli rad” i „Samo ovaj odlomak” ostaju dostupni. U zasebnoj provjeri s istim upisima bez prijave obje uloge i dalje mogu odabrati svaki od dvaju filtara.

## Usporedba

Chromium u studentskoj i nastavničkoj ljusci. Podaci su simulirani. Uspoređen je odabrani gumb „Cijeli rad” u izborniku „Što se reproducira”. Širine i visine su u CSS pikselima. Snimke su dvostruke gustoće.

| Širina | Tema | Pogled | Veličina i debljina slova gumba | Visina prije i poslije | Snimke |
|---|---|---|---|---|---|
| 360 | svijetla | student | 15px / 400 | 43,75 / 43,75 | [prije](prije-360-student-light.png) i [poslije](poslije-360-student-light.png) |
| 360 | svijetla | nastavnik | 15px / 400 | 43,75 / 43,75 | [prije](prije-360-teacher-light.png) i [poslije](poslije-360-teacher-light.png) |
| 360 | tamna | student | 15px / 400 | 43,75 / 43,75 | [prije](prije-360-student-dark.png) i [poslije](poslije-360-student-dark.png) |
| 360 | tamna | nastavnik | 15px / 400 | 43,75 / 43,75 | [prije](prije-360-teacher-dark.png) i [poslije](poslije-360-teacher-dark.png) |
| 390 | svijetla | student | 15px / 400 | 43,75 / 43,75 | [prije](prije-390-student-light.png) i [poslije](poslije-390-student-light.png) |
| 390 | tamna | nastavnik | 15px / 400 | 43,75 / 43,75 | [prije](prije-390-teacher-dark.png) i [poslije](poslije-390-teacher-dark.png) |
| 400 | svijetla | student | 15px / 400 | 43,75 / 43,75 | [prije](prije-400-student-light.png) i [poslije](poslije-400-student-light.png) |
| 400 | tamna | nastavnik | 15px / 400 | 43,75 / 43,75 | [prije](prije-400-teacher-dark.png) i [poslije](poslije-400-teacher-dark.png) |
| 1050 | svijetla | student | 15px / 400 | 43,75 / 43,75 | [prije](prije-1050-student-light.png) i [poslije](poslije-1050-student-light.png) |
| 1050 | tamna | nastavnik | 15px / 400 | 43,75 / 43,75 | [prije](prije-1050-teacher-dark.png) i [poslije](poslije-1050-teacher-dark.png) |
| 1250 | svijetla | student | 15px / 400 | 43,75 / 43,75 | [prije](prije-1250-student-light.png) i [poslije](poslije-1250-student-light.png) |
| 1250 | tamna | nastavnik | 15px / 400 | 43,75 / 43,75 | [prije](prije-1250-teacher-dark.png) i [poslije](poslije-1250-teacher-dark.png) |
| 1440 | svijetla | student | 15px / 400 | 43,75 / 43,75 | [prije](prije-1440-student-light.png) i [poslije](poslije-1440-student-light.png) |
| 1440 | tamna | nastavnik | 15px / 400 | 43,75 / 43,75 | [prije](prije-1440-teacher-dark.png) i [poslije](poslije-1440-teacher-dark.png) |

## Podudarnost s uzorkom

| Svojstvo | Uzorak PR.opseg u PartDialogs.tsx i uzor/stil.ograden.css | Mjerenje u Chromiumu |
|---|---|---|
| Pismo gumba | Replay Instrument | Replay Instrument, Segoe UI, sans-serif |
| Veličina i prored gumba | 15 px, 1,45 | 15 px i 21,75 px |
| Unutarnji razmak gumba | 11 px okomito i 4 px vodoravno | 11 px i 4 px |
| Boja teksta | var(--text) | #22231f u svijetloj i #f6f5f0 u tamnoj temi |
| Širina | 100 % | Jednaka u svakom paru, bez vodoravnog prelijevanja |

Tablica navodi debljinu slova samoga gumba. Unutar njega naslov odabranog retka i dalje ima debljinu 700 iz postojećeg pravila za odabir. Visina izbornika prilagođava se broju redaka.

Snimke dolaze iz zajedničkih izgradnji val81 (hRGLeTQeQCyuz24s8xEhb) i val83 (RTwAT0DjdVVtPbLwjaO-J). Uključuju i druge zahvate. Provjereni su kod izbornika, poruke i stil uzorka. U obje izgradnje stranica reprodukcije sadrži istu dodatnu izmjenu iz #3548 na traci i njezinoj najavi. Usporedba se odnosi na odabire podrijetla teksta.
