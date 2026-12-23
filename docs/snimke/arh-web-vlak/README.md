# Web vlak: tablica razlika u izgledu

Uspoređeni su main `11299c0f` i vlak s istim testovima (134 testa, izmišljeni podaci) na širinama 390, 768, 1280 i 1920 px. Uspoređeni su položaj, veličina, razmaci, boje i tekst svakog elementa na kraju testa.

| Zaslon | Razlika | Uzrok | Snimka |
| --- | --- | --- | --- |
| Student, dnevnik pristupa radu, neuspjelo učitavanje | „Pokušaj ponovno” sada stvarno ponovno učitava dnevnik. Na mainu poveznica ostavlja poruku o neuspjehu. | namjerno | `dnevnik-rada-nedostupan.png`, `dnevnik-rada-nedostupan-svijetla.png`, `dnevnik-rada-nedostupan-tamna.png` |
| Nastavnik, zahtjevi za mentorstvo, nakon odobrenja | Poruka „Zahtjev je odobren; mentorstvo je nastalo.” ostaje vidljiva i nakon osvježenja popisa. | namjerno | `odobrenje-mentorstva.png`, `odobrenje-mentorstva-svijetla.png`, `odobrenje-mentorstva-tamna.png` |
| Nastavnik, radna ocjena, spremljena bez objave | Na mainu nakon spremanja i dalje piše „Ocjena još nije upisana.” Sada piše „3 (dobar). Ocjena je spremljena na poslužitelju, student je još ne vidi.” | namjerno | `ocjena-bez-objave-svijetla.png`, `ocjena-bez-objave-tamna.png` |
| Nastavnik, radna ocjena, nova ocjena bez objave uz raniju objavljenu | Na mainu piše samo ranije objavljena ocjena. Sada piše nova ocjena, da je student još ne vidi i koju raniju ocjenu vidi. | namjerno | `ocjena-ranija-objava-svijetla.png`, `ocjena-ranija-objava-tamna.png` |
| Ustanova, pragovi podrijetla, polje „Vrsta praga” | Na 400 i 390 px polje je široko 140 px umjesto 160 px. Na 1440, 1250 i 1050 px nema razlike. | namjerno, vraća predviđenu mjeru | `vrsta-praga-svijetla.png`, `vrsta-praga-tamna.png` |
| Student, moji zadaci, gumb za prikvačivanje zadatka | Prema mainu `9777e52c` nema razlike ni na jednoj širini, slike su jednake u svakom pikselu. Razlika od 44 prema 40 px na 1280 px izmjerena je na ranijem buildu maina. | pravilo više ne ovisi o redoslijedu stilova u buildu | `gumb-prikvaci-svijetla.png`, `gumb-prikvaci-tamna.png` |
| Student, dnevnik pristupa, i nastavnik, zahtjevi koji se ne mogu učitati | „Pokušaj ponovno” je gumb umjesto poveznice. | namjerno | nema, slike su jednake u svakom pikselu |

Još četiri testa razlikuju se zbog trenutka snimanja (prazni elementi bez veličine i stranica popisa koja se još učitava), a ne zbog vlaka. Ostali su testovi jednaki na sve četiri širine.

Usporedba je otkrila i neželjenu razliku: odlomak „Mentorstvo nastaje kad…” izgubio je razmak od 12 px jer su dva pravila jednake snage promijenila redoslijed. Popravljeno je u `FirstStep.module.css`, a ponovljeno mjerenje daje jednak razmak kao na mainu.

Parovi prije i poslije za dva promijenjena zaslona snimljeni su i na 1440, 1250, 1050 i 400 px, u svijetloj i tamnoj temi (datoteke `-svijetla` i `-tamna`).

Banka komentara: poruka o ishodu radnje u retku sada se dovede u vidljivi dio stranice, s razmakom od 12 px od ruba. Mijenja se samo pomicanje stranice, raspored i izgled retka ostaju isti.

## Dopuna: ocjena, pragovi i gumb za prikvačivanje

Uspoređeni su main `9777e52c` i vlak `8f44ecb3`, s istim izmišljenim podacima, u svijetloj i tamnoj temi. Mjere su iste u obje teme. Širine su u px.

| Mjera | 1440 | 1280 | 1250 | 1050 | 400 | 390 |
| --- | --- | --- | --- | --- | --- | --- |
| Visina rečenice, ocjena bez objave | 19,5 → 39 | nije mjereno | 19,5 → 58,5 | 19,5 → 19,5 | 19,5 → 39 | nije mjereno |
| Visina rečenice, uz raniju objavu | 19,5 → 78 | nije mjereno | 19,5 → 97,5 | 19,5 → 19,5 | 19,5 → 78 | nije mjereno |
| Širina polja „Vrsta praga” | 248,6 → 248,6 | nije mjereno | 220 → 220 | 220 → 220 | 160 → 140 | 160 → 140 |
| Širina gumba za prikvačivanje | 45,2 → 45,2 | 40 → 40 | 40 → 40 | 40 → 40 | 44 → 44 | nije mjereno |

Dulja rečenica pomiče ostatak kartice s ocjenom prema dolje za razliku u visini. Na 1050 px stane u jedan redak pa se raspored ne mijenja.
