# R-201 · Redoslijed unosa u nastavničkom pregledu

Na kartici „Reprodukcija” u „Pregledu rada” uspoređeno je dvanaest izmišljenih lijepljenja s jednakom minutom. Broj znakova služi za prepoznavanje stavke. Prije promjene nakon 201 i 202 slijedili su 211 i 212. Sada slijede 203 i 204. Sve stavke iz istog izvora zadržavaju red kojim su stigle. Vremena iz različitih izvora ne daju podatak o međusobnom redoslijedu pri jednakom vremenu.

## Usporedba

Cijeli prozor u ljusci aplikacije snimljen je dvostrukom oštrinom. Na telefonu je treća stavka u sredini zaslona. Visina retka i veličina slova su u CSS pikselima. Mjerenje se odnosi na treću stavku i njezinu poveznicu „Skoči”.

| Širina i tema | Visina retka | Slova poveznice i debljina | Boja poveznice | Snimke |
|---|---:|---|---|---|
| 390, svijetla | 192.75 | 13.5px / 400 | rgb(111, 87, 34) | [prije](prije-390-light.png) · [poslije](poslije-390-light.png) |
| 390, tamna | 192.75 | 13.5px / 400 | rgb(227, 194, 133) | [prije](prije-390-dark.png) · [poslije](poslije-390-dark.png) |
| 400, svijetla | 192.75 | 13.5px / 400 | rgb(111, 87, 34) | [prije](prije-400-light.png) · [poslije](poslije-400-light.png) |
| 400, tamna | 192.75 | 13.5px / 400 | rgb(227, 194, 133) | [prije](prije-400-dark.png) · [poslije](poslije-400-dark.png) |
| 1050, svijetla | 38.25 | 13.5px / 400 | rgb(128, 101, 41) | [prije](prije-1050-light.png) · [poslije](poslije-1050-light.png) |
| 1050, tamna | 38.25 | 13.5px / 400 | rgb(227, 194, 133) | [prije](prije-1050-dark.png) · [poslije](poslije-1050-dark.png) |
| 1250, svijetla | 38.25 | 13.5px / 400 | rgb(128, 101, 41) | [prije](prije-1250-light.png) · [poslije](poslije-1250-light.png) |
| 1250, tamna | 38.25 | 13.5px / 400 | rgb(227, 194, 133) | [prije](prije-1250-dark.png) · [poslije](poslije-1250-dark.png) |
| 1440, svijetla | 38.25 | 13.5px / 400 | rgb(128, 101, 41) | [prije](prije-1440-light.png) · [poslije](poslije-1440-light.png) |
| 1440, tamna | 38.25 | 13.5px / 400 | rgb(227, 194, 133) | [prije](prije-1440-dark.png) · [poslije](poslije-1440-dark.png) |

Uzorak A u `docs/plan/izgled-a/uzorak.css` predviđa redak od najmanje 56 px, poveznicu od 14,5 px i debljinu 550. Ovdje je zadržana postojeća tablica, na telefonu popis s odvojenim stavkama. Poveznica ostaje podcrtana. Izračunate vrijednosti prije i poslije iste su u svim parovima. Nema vodoravnog prelijevanja. Izgled i tekst sučelja nisu mijenjani.

Treća poveznica otvorena je klikom u svijetloj i tipkom Enter u tamnoj temi. Kada vrijeme nije dovoljno za točan korak, otvara se početak sesije s objašnjenjem. Escape s fokusom na klizaču zatvara prozor.

Prije je korištena zajednička izgradnja nad `ef9a969e`, poslije zajednička izgradnja nad `120472d9` s ispravkom `6f1f3614`. Uspoređene su datoteke obaju prikaza. U mapi pregleda razlikuju se samo model i test. Komponente stranice i popisa te stilovi jednaki su. Ostale razlike pripadaju uređivaču i panelu prije predaje.
