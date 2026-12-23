# Vlak A: tablica razlika u izgledu

Uspoređeni su main `d6e0828e` i vlak A, s istim izmišljenim podacima, na 1440, 1250, 1050 i 400 px u svijetloj i tamnoj temi. Na svakoj je slici lijevo stanje prije, desno poslije. Uz svaku snimku postoje dvije datoteke: `-svijetla.png` i `-tamna.png`.

| Zaslon | Razlika | Uzrok | Snimka |
| --- | --- | --- | --- |
| Ustanova, dnevnik radnji, početak | Popis se čita s poslužitelja u dijelovima po 50 zapisa, a na zaslonu ih je i dalje 25 po stranici. Graf zato broji samo učitane zapise i ispod njega to piše. Iz uvoda je izbačeno „ni sve starije radnje”. | namjerno, novi način čitanja (S9d) | `dnevnik-popis` |
| Ustanova, dnevnik radnji, nazivi radnji | „Mentorstva prenesena” → „Mentorstvo ili mjesto u povjerenstvu preneseno”; „Rok uloge postavljen” → „Rok uloge zadan ili promijenjen”; „Faza završnog rada promijenjena” → „Faza završnog ili diplomskog rada promijenjena”; „Obrazac završnog rada promijenjen” → „Obrazac završnog ili diplomskog rada promijenjen”; „Zamjena mentora prekinuta” → „Zamjena mentora završena”. | namjerno, naziv odgovara onome što poslužitelj bilježi | `dnevnik-popis`, `dnevnik-dno` |
| Ustanova, dnevnik radnji, polje „Ime izvršitelja” | Uputa sada kaže „Upišite barem dva znaka.” Uz jedan znak piše „Upišite još jedan znak da pretraga krene.” Na mainu se filtrira već po jednom znaku. | namjerno, traži poslužitelj | `dnevnik-jedno-slovo` |
| Ustanova, dnevnik radnji, promjena filtra | Novo stanje „Učitavanje radnji” i nova poruka „Radnje se ne mogu prikazati” s gumbom „Pokušajte ponovno”. Na mainu ta stanja ne postoje jer se filtrira u pregledniku. | namjerno | `dnevnik-ucitavanje`, `dnevnik-greska` |
| Ustanova, radnje operatera | „Promjena znaka ustanove” → „Promjena izgleda ustanove”; „Promjena prava na infrastrukturu” → „Dodjela ili opoziv prava na infrastrukturu”. | namjerno | `radnje-operatera` |
| Ustanova, čuvanje podataka, zadržavanje koje je već skinuto | „Popis je ponovno učitan.” → „Provjerite popis.” | namjerno, popis se može i ne učitati | `zadrzavanje-skinuto` |
| Uređivač, priprema za mentora, poslužitelj ne odgovara | „Priprema nije poslana.” → „Nije potvrđeno da je priprema poslana.” | namjerno, ishod nije poznat | `priprema-503` |
| Uređivač, priprema za mentora, istekla prijava | „tekst pripreme nije poslan” → „nije potvrđeno da je priprema poslana” | namjerno | `priprema-401` |
| Poruke, odbijena poruka poslije pokušaja bez odgovora | „Provjerite tekst pa pošaljite ponovno.” → „Nije poznato je li poruka prije toga poslana, provjerite razgovor prije ponovnog slanja.” Poruka na većini širina ima redak više. | namjerno | `poruka-neprihvacena-poslije-nepoznatog` |
| Student, napomena uz sažetak, bez odgovora | „Osvježite stranicu prije ponovnog pokušaja.” → „Pokušajte ponovno: ista se napomena neće dodati dvaput.” | namjerno, ponovni pokušaj više ne stvara dvojnik | `napomena-nepoznato` |
| Kolegij, plan po tjednima, dodavanje materijala bez odgovora | „Nije potvrđeno je li materijal dodan.” → „Nije poznato je li materijal dodan.” | namjerno | nema, samo tekst |
| Student, prigovor na događaj, bez odgovora | „Tekst trenutačno nije moguće poslati. Pokušaj ponovno.” → „Nije poznato je li tekst poslan. Pokušaj ponovno za koji trenutak.” | namjerno | nema, samo tekst |
| Nastavnik, objava i pregled kad stigne nova predaja (C1) | Tih devet stanja već je na mainu. Snimke su ovdje samo priložene. | nije razlika ovog vlaka | `docs/snimke/arh-c1/` |

## Nove poruke poslije nepoznatog ishoda

Ako jedan pokušaj ostane bez odgovora, a sljedeći poslužitelj odbije, zaslon više ne tvrdi da ništa nije spremljeno. Takva poruka, na istom mjestu i u istom obliku kao dosadašnja poruka o grešci, postoji na ovim zaslonima: obavijesti ustanove, pokrivenost Lekte, razgovori i novi razgovor, verzije etapa, prijava problema, razgovor o radu, mentorstva, obavijesti nastavnika, upitnici, objava ocjene, radni timovi i rubrika. Snimljen je razgovor kao primjer; ostale nisu snimljene.

## Bez razlike

`FirstStep.module.css` ima jedno pravilo za odlomak umjesto dvostruke klase. Mjereno na 6 stanja, 4 širine i 2 teme (48 usporedbi): mijenja se samo okvir samog odlomka (viši 12 px, na 1440 px 13,5 px, i toliko ranije počinje). Donji rub odlomka i svi ostali elementi na istom su mjestu.

Ni na jednoj snimci vlaka nema vodoravnog pomicanja stranice.
