# R-43 · Zamišljeni prikaz nakon oporavka

Poslije prijave da dio koraka nije zaprimljen dokument se može obnoviti u više koraka istog događaja. Posljednji korak katkad vrati identifikator odlomka i uz njega tekst koji se već vidio. Taj odlomak više se ne nudi za izostavljanje kao da je sav tekst dodan u tom koraku. Zaseban kasniji umetak ostaje dostupan.

## Usporedba

Ogledni zapis ima tri koraka oporavka, od promjene 2 do 4. Peta je zaseban umetak „Danas smo zalili voćke u vrtu.” Snimke prikazuju ponudu pri petoj promjeni. Prije se nudio i cijeli obnovljeni odlomak. Poslije se nudi samo kasniji umetak. Prijava dolazi iz zapisa i ne tumači se razlog prekida.

U tablici su mjerenja tipke za petu promjenu. Visina je u CSS pikselima. Snimke su u dvostrukoj oštrini, u stvarnoj ljusci aplikacije s izmišljenim podacima.

| Širina i tema | Uloga | Visina | Slova i debljina | Boja teksta | Snimke |
|---|---|---:|---|---|---|
| 360, svijetla | nastavnik | 57.00 | 16px / 500 | rgb(34, 35, 31) | [prije](prije-360-light.png) i [poslije](poslije-360-light.png) |
| 360, tamna | nastavnik | 57.00 | 16px / 500 | rgb(246, 245, 240) | [prije](prije-360-dark.png) i [poslije](poslije-360-dark.png) |
| 390, svijetla | student | 44.00 | 16px / 500 | rgb(34, 35, 31) | [prije](prije-390-light.png) i [poslije](poslije-390-light.png) |
| 390, tamna | student | 44.00 | 16px / 500 | rgb(246, 245, 240) | [prije](prije-390-dark.png) i [poslije](poslije-390-dark.png) |
| 400, svijetla | student | 44.00 | 16px / 500 | rgb(34, 35, 31) | [prije](prije-400-light.png) i [poslije](poslije-400-light.png) |
| 400, tamna | nastavnik | 44.00 | 16px / 500 | rgb(246, 245, 240) | [prije](prije-400-dark.png) i [poslije](poslije-400-dark.png) |
| 1050, svijetla | student | 44.00 | 16px / 500 | rgb(34, 35, 31) | [prije](prije-1050-light.png) i [poslije](poslije-1050-light.png) |
| 1050, tamna | nastavnik | 44.00 | 16px / 500 | rgb(246, 245, 240) | [prije](prije-1050-dark.png) i [poslije](poslije-1050-dark.png) |
| 1250, svijetla | student | 44.00 | 16px / 500 | rgb(34, 35, 31) | [prije](prije-1250-light.png) i [poslije](poslije-1250-light.png) |
| 1250, tamna | nastavnik | 44.00 | 16px / 500 | rgb(246, 245, 240) | [prije](prije-1250-dark.png) i [poslije](poslije-1250-dark.png) |
| 1440, svijetla | student | 44.00 | 16px / 500 | rgb(34, 35, 31) | [prije](prije-1440-light.png) i [poslije](poslije-1440-light.png) |
| 1440, tamna | nastavnik | 44.00 | 16px / 500 | rgb(246, 245, 240) | [prije](prije-1440-dark.png) i [poslije](poslije-1440-dark.png) |

Uzorak reprodukcije u `docs/plan/izgled-a/README.md` za postojeći prozor traži tamnu plohu `#222323`. Uspoređena je tipka za valjani umetak prije i poslije uklanjanja nepouzdane ponude. Tamna podloga tipke je `#222323`, svijetla `#faf9f6`. Izračunati stilovi i visina tipke podudaraju se u svakom paru. Prozor zadržava postojeće stilove i oznaku zamišljenog prikaza. Nijedan ispitani prikaz nema vodoravno prelijevanje.

Provjeren je odabir dodirivanjem na telefonu, klikom i tipkom Enter na računalu. Izostavljanje pete promjene ostavlja obnovljeni odlomak cijelim. Fokus prelazi na „Vrati prikaz rada”. Povratak tom tipkom ili tipkom Escape vraća tekst pete promjene. Na četvrtoj promjeni više nema ponude za izostavljanje kada postoji samo obnovljeni tekst.

Usporedba koristi dvije zajedničke izgradnje. Između njih u području reprodukcije razlikuju se samo izvori ovog popravka i pripadajući testovi. Razlike ostalih prikaza izvan reprodukcije nisu predmet ove provjere.
