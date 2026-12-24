# Anonimno ocjenjivanje: snimke i razlike u izgledu

Uspoređeni su main `93c36b48` i grana `claude/arh-s8c-web` na `16f2873e` (PR #2879). Svi su podaci izmišljeni. Svaki je prikaz snimljen na 1440, 1250, 1050 i 400 px, u svijetloj i tamnoj temi, a slika obuhvaća prvih 900 px visine.

Datoteke se zovu `<naziv>-<širina>-<svijetla ili tamna>.png`. U parovima (`par-…`) lijevo je prije, desno poslije.

## Novi prikazi

| Prikaz | Što se vidi | Snimka |
| --- | --- | --- |
| Prekidač, ponuda | Imena su prikazana, anonimno ocjenjivanje može se uključiti. | `prekidac-ponuda` |
| Prekidač, upozorenje | Studenti su već počeli pisati: upozorenje prije uključivanja, gumb za potvrdu i „Odustani”. | `prekidac-upozorenje` |
| Prekidač, uključeno | Stanje nakon uključivanja. | `prekidac-ukljuceno` |
| Prekidač, prekasno | Neki je rad već predan, pa se anonimno ocjenjivanje više ne može uključiti. | `prekidac-kasno` |
| Popis predaja, imena skrivena | Uz rad stoji šifra. Umjesto vremena predaje piše „vrijeme se ne prikazuje”. | `sifre-popis-predaja` |
| Pregled rada, imena skrivena | Naslov je bez imena. Piše da se vrijeme predaje vidi kad se prikažu imena. | `sifre-pregled-rada` |
| Objava imena, čeka ocjene | Neki predani radovi još nemaju objavljenu ocjenu. | `objava-ceka-ocjene` |
| Objava imena, upozorenje | Potvrda prije prikaza imena. | `objava-upozorenje` |
| Objava imena, gotovo | Imena su prikazana. | `objava-imena-prikazana` |

## Razlike kad imena nisu skrivena

| Zaslon | Razlika | Uzrok | Snimka |
| --- | --- | --- | --- |
| Popis predaja | Dodan je odjeljak „Anonimno ocjenjivanje”. Popis je ispred preuzimanja, redovi su niži, a napomena o objavi stoji jednom iznad popisa. | namjerno | `par-popis-predaja` |
| Pregled rada | Gumbi stoje desno od teksta, napomene su spojene, kartice počinju više na stranici. Na 400 px gumbi su ispod teksta. | namjerno | `par-pregled-rada` |
| Popis predaja, „Preuzmi CSV” i „Preuzmi Excel” | Kutovi su 12 px, kao na mainu. Na odobrenom izgledu (`28f16811`) bili su 5 px. | **nenamjerno, čeka odluku** | `par-poveznica` |
| Usporedba verzija | Okvir s tekstom niži je za 24 px (na 400 px dno okvira izlazi iz slike) jer nema razmaka od 8 px između odlomaka. | **nenamjerno, čeka odluku** | `par-usporedba` |

Snimljeni su i pregled teksta rada, verzije, konzultacije, zbirni pregled, produljenje, početna i Merlin. Ondje nema razlike osim zaglađivanja rubova.

## Kutovi poveznica za preuzimanje

`par-poveznica` uspoređuje raniji build iste grane, koji još ima pravilo `.status a`, i `16f2873e`. U ranijem buildu prekidač i oznake studenata izgledaju drukčije jer su dovršeni poslije, pa se na tim slikama gledaju samo poveznice. Mjere su iste u obje teme.

| Mjera | 1440 | 1250 | 1050 | 400 |
| --- | --- | --- | --- | --- |
| Kutovi | 5 → 12 px | 5 → 12 px | 5 → 12 px | 5 → 12 px |
| Razmak lijevo i desno | 10 → 10 px | 10 → 10 px | 10 → 10 px | 10 → 10 px |
| Širina, CSV i Excel | 119 i 125,9 px, isto | 105,6 i 111,7 px, isto | 105,6 i 111,7 px, isto | 105,6 i 111,7 px, isto |
| Visina | 49,7 px, isto | 44 px, isto | 44 px, isto | 44 px, isto |

Dva su pravila određivala iste kutove. Commit `20de8337d` izbrisao je `.status a` (5 px), pa sada vrijedi `:is(.taskActions,.exportRow) a` iz `n17/overview.module.css` (12 px). Susjedni gumbi imaju 5 px.

Za povratak na 5 px treba iz tog pravila ukloniti zaobljenje za `.exportRow a`. Isto pravilo koriste i preuzimanja na zbirnom pregledu i izvoz kod mentora, pa bi se i ondje promijenili kutovi. Taj popravak nije napravljen ni izmjeren.

## Okvir na usporedbi verzija

Pravila `.stack p` (`work/card-stack.module.css`, razmak 0) i `.paper p` (`n07/work-page.module.css`, razmak 8 px) jednake su snage, pa ishod ovisi o redoslijedu stilova u buildu.

Brisanje pravila `.stack p, .stack ul` provjereno je na zasebnom buildu: usporedba je tada jednaka mainu na sve četiri širine i u obje teme, a ostali se obični zasloni ne mijenjaju. Popravak nije u PR-u #2879.

## Mjere, popis predaja i pregled rada

Mjereno ranije, na `5ee6378` → `28f16811`, u svijetloj temi. Na `16f2873e` nije ponovno mjereno. Vrijednosti su u px.

| Mjera | 1440 | 1250 | 1050 | 400 |
| --- | --- | --- | --- | --- |
| Popis predaja, visina stranice | 1887 → 1501 | 1671 → 1330 | 1664 → 1323 | 2223 → 1974 |
| Popis predaja, početak prvog reda | 881 → 478 | 780 → 423 | 774 → 416 | 979 → 589 |
| Popis predaja, visina običnog reda | 152 → 104 | 135 → 92 | 135 → 92 | 201 → 155 |
| Pregled rada, visina stranice | 1729 → 1620 | 1729 → 1620 | 1667 → 1558 | 1923 → 1887 |
| Pregled rada, početak kartica | 827 → 718 | 827 → 718 | 764 → 655 | 946 → 910 |

## Napomena o oglednim podacima

„Postavka trenutačno nije dostupna.” i slične poruke dolaze iz oglednih podataka, u kojima neki putovi nemaju odgovor. Nisu dio ove promjene.
