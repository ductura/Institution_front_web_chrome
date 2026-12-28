# R-54. Povratak na kraj cijelog rada tipkom End

U oglednom zapisu student upiše „Uvod”, izbriše riječ i unese „Uvod!”. Pregled se otvara na trećoj promjeni. Nakon izbora „Ono što je odbačeno” ostaje jedan korak. Izborom „Cijeli rad” vraćaju se sva tri koraka, s položajem na prvome. Snimke prikazuju sljedeći pritisak na End dok klizač ima fokus.

| Što se provjerava | Prije | Poslije |
| --- | --- | --- |
| Položaj klizača | 3 | 3 |
| Dostupna vrijednost | Promjena 1 od 3 | Promjena 3 od 3 |
| Tekst rada | Uvod | Uvod! |
| Fokus | Ostaje na istom klizaču | Ostaje na istom klizaču |

Na svim širinama koriste se puna ljuska, Chromium i dvostruka oštrina. Usporedba prati postojeći uzor REPRODUKCIJA-IZGLED-2. Nema promjene CSS-a ili strukture prozora. Nakon otvaranja izbora slijedi upravljanje tipkama Enter i End. Esc zatvara reprodukciju. Zasebna provjera uključuje Home, strelice, PageUp, PageDown, klik, povlačenje i dodir.

## Izmjereni stil klizača

| Širina u px | Tema | Pogled | Veličina pisma u px / debljina | Visina u px prije / poslije | Snimke |
| ---: | --- | --- | --- | --- | --- |
| 360 | svijetla | student | 15px / 400 | 32 / 32 | [prije](prije-360-student-light.png) i [poslije](poslije-360-student-light.png) |
| 360 | svijetla | nastavnik | 15px / 400 | 32 / 32 | [prije](prije-360-teacher-light.png) i [poslije](poslije-360-teacher-light.png) |
| 360 | tamna | student | 15px / 400 | 32 / 32 | [prije](prije-360-student-dark.png) i [poslije](poslije-360-student-dark.png) |
| 360 | tamna | nastavnik | 15px / 400 | 32 / 32 | [prije](prije-360-teacher-dark.png) i [poslije](poslije-360-teacher-dark.png) |
| 390 | svijetla | student | 15px / 400 | 32 / 32 | [prije](prije-390-student-light.png) i [poslije](poslije-390-student-light.png) |
| 390 | tamna | nastavnik | 15px / 400 | 32 / 32 | [prije](prije-390-teacher-dark.png) i [poslije](poslije-390-teacher-dark.png) |
| 400 | svijetla | student | 15px / 400 | 32 / 32 | [prije](prije-400-student-light.png) i [poslije](poslije-400-student-light.png) |
| 400 | tamna | nastavnik | 15px / 400 | 32 / 32 | [prije](prije-400-teacher-dark.png) i [poslije](poslije-400-teacher-dark.png) |
| 1050 | svijetla | student | 15px / 400 | 32 / 32 | [prije](prije-1050-student-light.png) i [poslije](poslije-1050-student-light.png) |
| 1050 | tamna | nastavnik | 15px / 400 | 32 / 32 | [prije](prije-1050-teacher-dark.png) i [poslije](poslije-1050-teacher-dark.png) |
| 1250 | svijetla | student | 15px / 400 | 32 / 32 | [prije](prije-1250-student-light.png) i [poslije](poslije-1250-student-light.png) |
| 1250 | tamna | nastavnik | 15px / 400 | 32 / 32 | [prije](prije-1250-teacher-dark.png) i [poslije](poslije-1250-teacher-dark.png) |
| 1440 | svijetla | student | 15px / 400 | 32 / 32 | [prije](prije-1440-student-light.png) i [poslije](poslije-1440-student-light.png) |
| 1440 | tamna | nastavnik | 15px / 400 | 32 / 32 | [prije](prije-1440-teacher-dark.png) i [poslije](poslije-1440-teacher-dark.png) |

Usporedba svih parova potvrdila je ista pravila prikaza, širinu, položaj, visinu i boju klizača unutar svakog para, bez vodoravnog prelijevanja dokumenta. Izračunati font je Replay Instrument, visina retka 21,75 px. Ispravak sluša izvorni događaj klizača na istom elementu. Razlika u sadržaju prati odabranu promjenu.

Uspoređene su zajedničke lokalne izgradnje na 46d05a91. Prije je gzV9rAFrIz0lNv5y972Px, poslije P5nGNzKnlZmjbupUEJZE5. Obje uključuju izmjenu R-54 vezanu uz prekide. U drugoj je i zasebna izmjena za prikaz naknadnih primitaka u istraživanju, koje u ovome pokusu ostaje zatvoreno. Razliku izolirano potvrđuje test komponente SessionBar s istim nizom položaja.
