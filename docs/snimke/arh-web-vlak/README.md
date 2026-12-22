# Web vlak: tablica razlika u izgledu

Uspoređeni su main `11299c0f` i vlak s istim testovima (134 testa, izmišljeni podaci) na širinama 390, 768, 1280 i 1920 px. Uspoređeni su položaj, veličina, razmaci, boje i tekst svakog elementa na kraju testa.

| Zaslon | Razlika | Uzrok | Snimka |
| --- | --- | --- | --- |
| Student, dnevnik pristupa radu, neuspjelo učitavanje | „Pokušaj ponovno” sada stvarno ponovno učitava dnevnik. Na mainu poveznica ostavlja poruku o neuspjehu. | namjerno | `dnevnik-rada-nedostupan.png` |
| Nastavnik, zahtjevi za mentorstvo, nakon odobrenja | Poruka „Zahtjev je odobren; mentorstvo je nastalo.” ostaje vidljiva i nakon osvježenja popisa. | namjerno | `odobrenje-mentorstva.png` |
| Student, dnevnik pristupa, i nastavnik, zahtjevi koji se ne mogu učitati | „Pokušaj ponovno” je gumb umjesto poveznice. | namjerno | nema, slike su jednake u svakom pikselu |

Još četiri testa razlikuju se zbog trenutka snimanja (prazni elementi bez veličine i stranica popisa koja se još učitava), a ne zbog vlaka. Ostali su testovi jednaki na sve četiri širine.

Usporedba je otkrila i neželjenu razliku: odlomak „Mentorstvo nastaje kad…” izgubio je razmak od 12 px jer su dva pravila jednake snage promijenila redoslijed. Popravljeno je u `FirstStep.module.css`, a ponovljeno mjerenje daje jednak razmak kao na mainu.
