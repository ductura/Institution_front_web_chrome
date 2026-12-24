# Selidba u `host/shared` (G3, web#2997): tablica razlika u izgledu

Uspoređeni su web `main` @ `1aac53e78` (`prije/`) i grana `claude/arh-g3-zajednicko` @ `98a5ffa9f` (`poslije/`), s istim izmišljenim podacima. Snimljeno je deset prizora na 1440, 1250, 1050 i 400 px, u svijetloj i tamnoj temi. `prije-ponovljeno/` je drugi krug istog `maina` i pokazuje koliko se snimke razlikuju bez ikakve izmjene koda. Ime je `<prizor>-<širina>-<tema>.png`.

U mapama su samo prizori s nekom razlikom i `8-nastavnik-zbirni-pregled` kao kontrola. Prizori `1-nastavnik-pregled`, `3-student-uz-predaju`, `4-student-podrijetlo` i `5-ustanova-pragovi` nemaju nijedan različit piksel ni u jednom od 32 para, pa nisu priloženi.

| Prizor | Razlika | Uzrok |
| --- | --- | --- |
| `7-nastavnik-popis-predaja` | svih 8 parova: „Preuzmi CSV” i „Preuzmi Excel” imaju kutove 5 px umjesto 12 px | namjerno, `98a5ffa9f` |
| `8-nastavnik-zbirni-pregled` | nema, 0 od 8 parova; kutovi ostaju 12 px | kontrola za `98a5ffa9f` |
| `9-nastavnik-usporedba-verzija` | svih 8 parova: odlomci u usporedbi opet imaju razmak, pa je okvir viši | namjerno, `39671557a` |
| `10-nastavnik-skriveno-vrijeme` | svih 8 parova: „Vrijeme predaje: vrijeme se ne prikazuje” postaje „Vrijeme predaje se ne prikazuje”; na 400 px redak je kraći za jedan red, pa je sve ispod njega više. Na 1440 px vide se i kutovi poveznica za izvoz, kao u prizoru 7 | namjerno, `39671557a` i `98a5ffa9f` |
| `2-nastavnik-sazetak` | 3 od 8 parova: 1250 obje teme, 1440 svijetla | šum snimanja, vidi niže |
| `6-nastavnik-sazetak-pragovi` | 6 od 8 parova: 1050 i 1250 obje teme, 1440 tamna, 400 svijetla | šum snimanja, vidi niže |

Prizori 9 i 10 pomaknuti su do promijenjenog mjesta, pa se zbog druge visine sadržaja pomiče i ostatak snimke.

**Šum.** Dva kruga istog `maina` razlikuju se u 9 od 16 snimaka prizora 2 i 6: tekst je isti, a oznake i rubovi pomaknuti su za oko jedan piksel snimke. Od 9 razlika u tablici, 6 ih se na istoj snimci pojavljuje i između dva kruga `maina`, s istim područjem i istim brojem piksela. Za `2-…-1250-svijetla`, `2-…-1440-svijetla` i `6-…-1250-svijetla` takav par postoji samo na drugoj snimci (`6-…-1440-svijetla`, isti broj piksela). Prizori 7, 8, 9 i 10 u dva kruga `maina` nemaju razlika.

Provjera pristupačnosti (axe) prošla je na svim snimkama u sva tri kruga.
