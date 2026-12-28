# R-24 · Čitanje izjave uz predaju na mobitelu

U snimljenom primjeru na širini 360 px gumb „Izgled” prekrivao je dio riječi „nije”. U studentovu prikazu nastavak rečenice izlazio je iz prvog zaslona. Nakon promjene čita se cijeli odgovor „U izjavi je navedeno da umjetna inteligencija nije korištena.” Tipka za zatvaranje zadržava fokus.

Izjava se i dalje dohvaća na izričit zahtjev. Dok čitatelj čeka na tipki, prikaz se po potrebi pomakne toliko da prikaže odgovor. Ako se čitatelj u međuvremenu pomakne ili prijeđe na drugu kontrolu, odgovor ga ne vraća na staro mjesto.

## Snimke i mjerenja

Chromium s izmišljenom predajom u obje teme, dvostruka gustoća piksela. Učitan je prikaz po tjednima. Na telefonu je otvorena „Priča rada”. Student čita odgovor pritiskom na Enter, nastavnik dodirom. Početni je položaj vrh stranice. U tablici je donja granica odlomka mjerena od vrha zaslona u CSS pikselima. Na 360 px zaslon je visok 800 px, na 390 i 400 px visok je 844 px. Na većim širinama uspoređuje se redoviti prikaz bez mobilne priče.

| Širina i tema | Uloga | Veličina i debljina slova | Dno odlomka prije i poslije | Pomak stranice prije i poslije | Snimke |
|---|---|---|---|---|---|
| 360, svijetla | student | 14px / 400 | 812.6 / 787.6 | 0 / 25 | [prije](prije-student-360-light.png) i [poslije](poslije-student-360-light.png) |
| 360, svijetla | nastavnik | 14px / 400 | 787.8 / 787.8 | 0 / 0 | [prije](prije-teacher-360-light.png) i [poslije](poslije-teacher-360-light.png) |
| 360, tamna | student | 14px / 400 | 812.6 / 787.6 | 0 / 25 | [prije](prije-student-360-dark.png) i [poslije](poslije-student-360-dark.png) |
| 360, tamna | nastavnik | 14px / 400 | 787.8 / 787.8 | 0 / 0 | [prije](prije-teacher-360-dark.png) i [poslije](poslije-teacher-360-dark.png) |
| 390, svijetla | student | 14px / 400 | 812.6 / 812.6 | 0 / 0 | [prije](prije-student-390-light.png) i [poslije](poslije-student-390-light.png) |
| 390, tamna | nastavnik | 14px / 400 | 787.8 / 787.8 | 0 / 0 | [prije](prije-teacher-390-dark.png) i [poslije](poslije-teacher-390-dark.png) |
| 400, svijetla | student | 14px / 400 | 812.6 / 812.6 | 0 / 0 | [prije](prije-student-400-light.png) i [poslije](poslije-student-400-light.png) |
| 400, tamna | nastavnik | 14px / 400 | 787.8 / 787.8 | 0 / 0 | [prije](prije-teacher-400-dark.png) i [poslije](poslije-teacher-400-dark.png) |
| 1050, svijetla | student | Skriveno | — | — | [prije](prije-student-1050-light.png) i [poslije](poslije-student-1050-light.png) |
| 1050, tamna | nastavnik | Skriveno | — | — | [prije](prije-teacher-1050-dark.png) i [poslije](poslije-teacher-1050-dark.png) |
| 1250, svijetla | student | Skriveno | — | — | [prije](prije-student-1250-light.png) i [poslije](poslije-student-1250-light.png) |
| 1250, tamna | nastavnik | Skriveno | — | — | [prije](prije-teacher-1250-dark.png) i [poslije](poslije-teacher-1250-dark.png) |
| 1440, svijetla | student | Skriveno | — | — | [prije](prije-student-1440-light.png) i [poslije](poslije-student-1440-light.png) |
| 1440, tamna | nastavnik | Skriveno | — | — | [prije](prije-teacher-1440-dark.png) i [poslije](poslije-teacher-1440-dark.png) |

## Usporedba s postojećim prikazom

Uzor je odlomak odgovora na zahtjev ispod tipke „Sakrij izjavu” u mobilnoj priči. Mjereni stilovi prije i poslije odgovaraju postojećem odlomku.

| Svojstvo | Prije | Poslije |
|---|---|---|
| Pismo, veličina, debljina i prored | Ductura UI, 14 px, 400, 20,3 px | Ductura UI, 14 px, 400, 20,3 px |
| Boja teksta u svijetloj temi | #242422 | #242422 |
| Boja teksta u tamnoj temi | #faf9f5 | #faf9f5 |
| Unutarnji razmak na kraju retka | 0 px | 44 px |

Sigurni rub uređaja u ovom je pokusu iznosio 0 px. Odlomak sada ostavlja mjesta za postojeće plutajuće tipke i pri pomicanju ostavlja barem 12 px ispod odgovora. Na širini 360 px studentu se stranica pomakla za 25 px, a nastavniku je cijeli odgovor stao bez pomicanja. Na širinama 390 i 400 px odgovor je stao bez pomicanja. U svih 14 parova širina, pismo, veličina, debljina i boja teksta provjerenog grafa ostali su jednaki i nije bilo vodoravnog preljeva.

Kada se čitatelj pomaknuo za 120 px dok je čekao odgovor, stranica je ostala na 120 px. Nakon prelaska tipkom Tab na drugu kontrolu preglednik je prilagodio položaj stranice za 20 ili 21 px pri dodavanju retka. U oba slučaja aplikacija je preskočila pomicanje do odgovora.

Snimke dolaze iz dviju zajedničkih izgradnji, val75 i val77. Uspoređene su datoteke prikaza, dohvata, poruka i grafa. Izgradnje sadrže i druge izmjene izvan provjerene komponente. Snimke prikazuju simulaciju u Chromiumu s oglednim odgovorima.
