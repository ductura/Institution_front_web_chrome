# Snimke grane `arh-tim-zapocni-rad`

Snimljeno u Chromiumu, gustoća 1, na 1440, 1250, 1050 i 400 px, u tamnoj temi. Podaci su iz testnih fixtura. Ime datoteke: `<zaslon>-<prije|poslije>-<širina>-tamna.png`. „Prije” je main `a9fa348d7`, „poslije” je `98f12a920`.

- `pocetak`: zadatak sa zajedničkim dokumentom tima, rad još nije započet.
- `vec-pisano`: isti zadatak, student je već pisao, a zajednički rad još nije započet.
- `tim-nedostupan`: stanje tima nije pročitano (poslužitelj je odgovorio greškom).

## Prije i poslije

| Zaslon | Prije | Poslije |
| --- | --- | --- |
| `pocetak` | „Novi rad, još ništa nije upisano”, „0 riječi”, gumb „Započni rad” bez napomene o timu | „Zajednički rad još nije započet”, bez broja riječi; uz gumb rečenica da rad vide svi članovi tima |
| `vec-pisano` | otvara se uređivač s dosadašnjim tekstom | isti početni zaslon kao `pocetak` |
| `tim-nedostupan` | isto kao `pocetak` prije: „još ništa nije upisano” i „0 riječi” | „Stanje tima trenutačno nije dostupno”, bez broja riječi; iznad gumba „Pokušaj ponovno”, uz gumb napomena da nije poznato je li rad zajednički |

## Preostale razlike

| Gdje | Razlika prema mainu | Razlog |
| --- | --- | --- |
| `pocetak` i `tim-nedostupan`, od 1050 px | pregled predloška stoji ispod gumba, a ne desno od njega | napomena zauzima mjesto desno od gumba |
| `pocetak` i `tim-nedostupan`, 400 px | pregled predloška pomaknut je niže | napomena stoji između gumba i predloška; na `tim-nedostupan` i poveznica „Pokušaj ponovno” |
| `vec-pisano`, sve širine | cijeli zaslon je drugi | namjerno: zajednički rad počinje izričitim klikom |

Nije snimljeno: svijetla tema i zadatak bez tima. Usporedba s vanjskim uzorom nije rađena.
