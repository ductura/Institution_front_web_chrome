# Pragovi podrijetla (E5): tablica razlika u izgledu

Uspoređeni su web `main` @ `80eebd6a3` (`prije/`) i grana `claude/arh-e5-pragovi-citanje` @ `54f00e32e` na istoj osnovi (`poslije/`), s istim izmišljenim podacima. Kasniji spoj maina `c06db9e88` ne mijenja iste datoteke. Svaka mapa ima 48 snimaka: šest prizora na 1440, 1250, 1050 i 400 px, u svijetloj i tamnoj temi. Ime je `<prizor>-<širina>-<tema>.png`. Provjera pristupačnosti (axe) na tim prizorima nema nalaza.

| Zaslon | Prije | Poslije | Uzrok | Prizor |
| --- | --- | --- | --- | --- |
| Nastavnik, pregled rada, „Sastav teksta po načinu unosa” | 3 retka; „Zalijepljeno, podrijetlo nepoznato” 15,4 % | 4 retka; „Zalijepljeno, podrijetlo nepoznato” 10 % i „Uneseno bez tipkanja, izvor nije opažen” 5,4 % | namjerno, čita se podjela na sedam vrsta | `1-nastavnik-pregled` |
| Nastavnik, sažetak, „Udio rada” | 3 dijela | 4 dijela, nova vrsta ima svoju sivu | namjerno | `2-nastavnik-sazetak` |
| Nastavnik, sažetak, „Pravila fakulteta” | jedno pravilo: 15,4 % prema 5 % | dva pravila: 10 % prema 5 % i 5,4 % prema 3 %, oba „za pregled”, „nije dokaz autorstva” | namjerno, prag za nepoznat unos prije nitko osim ustanove nije vidio | `6-nastavnik-sazetak-pragovi` |
| Student uz predaju, „Nastanak teksta” | isto jedno pravilo | ista dva pravila kao kod nastavnika | namjerno, student i nastavnik vide isto | `3-student-uz-predaju` |
| Student, „Podrijetlo teksta” | 81 %, 4 %, 15 % | 80,6 %, 4 %, 10 %, 5,4 % | namjerno, jedna decimala kao kod nastavnika | `4-student-podrijetlo` |
| Ustanova, „Pragovi po vrsti podrijetla” | 6 redaka; sedmi samo ako je prag spremljen | uvijek 7 redaka | namjerno | `5-ustanova-pragovi` |

Izmjena tipova poziva klijenta (G2) nema vidljivih razlika.

Na 400 px prizor `3-student-uz-predaju` ne hvata retke pragova; vide se na širim snimkama.
