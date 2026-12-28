# R-95. Ponovna izmjena odlomka

U oglednom radu nastaje drugi odlomak. Slijede upis „Vrt” u prvi, „Stablo.” u drugi i „ u gradu.” ponovno u prvi odlomak. Zadnja dopuna „ List.” u drugom odlomku prethodi predaji. Iz zapisa se vidi redoslijed izmjena. Ne zna se kojim se dijelom rada osoba u međuvremenu bavila.

Prije izmjene među ključnim trenucima postoje prvi tekst i predaja. U novom se prikazu između njih nudi „Ponovna izmjena odlomka (izvedeno)”. Opis gumba za čitač ekrana glasi „Izvedeno iz redoslijeda izmjena dvaju odlomaka.” Otvaranje vodi na promjenu 4 od 5, a predaja na 5 od 5. Zatvaranje tipkom Esc vraća fokus na gumb kojim je otvoren prikaz.

## Usporedba

Snimke dolaze iz Chromiuma u obje uloge i obje teme, s istim oglednim podacima iz simulacije. Širine i visine u tablici prikazane su u CSS pikselima. Gustoća snimki je 2×. Na prvoj snimci mjeri se postojeći gumb prve predaje, a na drugoj novi gumb unutar istog popisa. Više redaka teksta na telefonu povećava visinu gumba.

| Širina | Tema | Pogled | Veličina i debljina slova | Visina uzora i novog gumba | Snimke |
|---|---|---|---|---|---|
| 360 | svijetla | student | 15,5px / 550 | 56 / 61,4 | [prije](prije-360-student-light.png) i [poslije](poslije-360-student-light.png) |
| 360 | svijetla | nastavnik | 15,5px / 550 | 56 / 61,4 | [prije](prije-360-teacher-light.png) i [poslije](poslije-360-teacher-light.png) |
| 360 | tamna | student | 15,5px / 550 | 56 / 61,4 | [prije](prije-360-student-dark.png) i [poslije](poslije-360-student-dark.png) |
| 360 | tamna | nastavnik | 15,5px / 550 | 56 / 61,4 | [prije](prije-360-teacher-dark.png) i [poslije](poslije-360-teacher-dark.png) |
| 390 | svijetla | student | 15,5px / 550 | 56 / 61,4 | [prije](prije-390-student-light.png) i [poslije](poslije-390-student-light.png) |
| 390 | tamna | nastavnik | 15,5px / 550 | 56 / 61,4 | [prije](prije-390-teacher-dark.png) i [poslije](poslije-390-teacher-dark.png) |
| 400 | svijetla | student | 15,5px / 550 | 56 / 61,4 | [prije](prije-400-student-light.png) i [poslije](poslije-400-student-light.png) |
| 400 | tamna | nastavnik | 15,5px / 550 | 56 / 61,4 | [prije](prije-400-teacher-dark.png) i [poslije](poslije-400-teacher-dark.png) |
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

Prijašnja izgradnja 6iPFmcBwpC_wZykyDER9i i nova JXstEkUx-aXsTkOyu62bJ sadrže i druge izmjene. Za ovaj su pokus uspoređene obje inačice prikaza ključnih trenutaka i odabira događaja, njihovi testovi, stilovi, zajedničke poruke i dvije datoteke za pripremu zapisa. U svakoj izgradnji odgovaraju izvornim datotekama ove grane prije i nakon promjene.

U dodatnim pokusima preglednik je prijavio nedostavljene korake prije upisa u drugi odlomak ili prije nastavka prvoga. Tada povratak nije ponuđen. Prvi poznati tekst i predaja ostaju dostupni. Provjerava se samo prvi mogući povratak. Ako se pokaže da neki od ta dva bloka nije odlomak ili već postoji pet drugih ključnih trenutaka, novi se redak ne prikazuje.

**Granica između događaja.** Za prikaz se traže tri uzastopna uređivanja odlomaka u zasebnim zabilježenim događajima. Više izmjena istoga odlomka zaredom računa se zajedno. Uređivač može povezati niz brzih izmjena istog izvora u jedan događaj sve dok ne prođe 400 milisekundi bez takve promjene. Ako se unutar jednoga događaja izmijeni više odlomaka, koraci ostaju u reprodukciji. Iz njih se zasebni povratak ne izvodi jer se iz zapisa ne mogu pouzdano razlikovati radnje nad više odlomaka.

U zasebnoj provjeri s tri spremanja i stvarnom predajom oglednog rada u lokalnom sustavu, student i nastavnik otvorili su promjenu 5 tipkom Enter i ponovno klikom nakon osvježavanja. U dvije druge predaje odvojeni su koraci bili grupirani u jedan događaj i povratak se nije prikazao. Za odluku se upotrebljavaju oznake događaja iz samoga zapisa. U prikazu se ne izračunava vrijeme između tipki.
