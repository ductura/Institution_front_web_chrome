# R-11 · Usporedba formule u odlomku

U odlomku „Izraz u retku glasi” promijenjen je samo eksponent jedine formule. Oba papira prikazuju ispravne matematičke izraze. Prije je nedostajao tekst ranijeg i kasnijeg zapisa. Poslije se u postojećem odjeljku „Promijenjene formule (LaTeX)” mogu pročitati `x^{2}` i `x^{3}`. I pri zamjeni papira prikaz prati vremenski redoslijed. Broj izmijenjenih znakova i dalje ne uključuje formulu.

## Snimke prozora reprodukcije

Chromium, izmišljeni zapis triju sesija, ista veličina prozora i dvostruka gustoća piksela za oba stanja. Na telefonu je odjeljak otvoren dodirom. Na računalu je otvoren klikom u svijetloj temi i tipkom Enter u tamnoj. Uspoređen je izračunati stil napomene o broju znakova u oba stanja.

| Širina i tema | Uloga | Veličina i debljina slova | Boja teksta | Snimke |
|---|---|---|---|---|
| 390, svijetla | student | 12px / 500 | rgb(76, 78, 71) | [prije](prije-390-light.png) i [poslije](poslije-390-light.png) |
| 390, tamna | nastavnik | 12px / 500 | rgb(196, 197, 192) | [prije](prije-390-dark.png) i [poslije](poslije-390-dark.png) |
| 400, svijetla | student | 12px / 500 | rgb(76, 78, 71) | [prije](prije-400-light.png) i [poslije](poslije-400-light.png) |
| 400, tamna | nastavnik | 12px / 500 | rgb(196, 197, 192) | [prije](prije-400-dark.png) i [poslije](poslije-400-dark.png) |
| 1050, svijetla | student | 13.12px / 500 | rgb(76, 78, 71) | [prije](prije-1050-light.png) i [poslije](poslije-1050-light.png) |
| 1050, tamna | nastavnik | 13.12px / 500 | rgb(196, 197, 192) | [prije](prije-1050-dark.png) i [poslije](poslije-1050-dark.png) |
| 1250, svijetla | student | 13.12px / 500 | rgb(76, 78, 71) | [prije](prije-1250-light.png) i [poslije](poslije-1250-light.png) |
| 1250, tamna | nastavnik | 13.12px / 500 | rgb(196, 197, 192) | [prije](prije-1250-dark.png) i [poslije](poslije-1250-dark.png) |
| 1440, svijetla | student | 13.12px / 500 | rgb(76, 78, 71) | [prije](prije-1440-light.png) i [poslije](poslije-1440-light.png) |
| 1440, tamna | nastavnik | 13.12px / 500 | rgb(196, 197, 192) | [prije](prije-1440-dark.png) i [poslije](poslije-1440-dark.png) |

Uzorak je postojeći odjeljak za samostalnu formulu u `CompareControls`. Pravila u `CompareControls.module.css` određuju za napomenu Ductura UI, debljinu 500, veličinu 0,75 rem u uskom prozoru i 0,82 rem u širem te boju `--rp-mid`. Na svim mjerenjima to je 12 ili 13,12 CSS piksela. Stil napomene nakon dopune ostaje jednak. Vodoravnog prelijevanja stranice nema.

Prije je korištena zajednička izgradnja val68, poslije zajednička izgradnja val70 s popravkom na osnovi `120472d9`. Kod komponente `CompareControls` i njezina stilska pravila identični su. Izgradnje također imaju različite izmjene drugih prikaza koji nisu predmet usporedbe.

Par zapisa LaTeX izostavlja se ako se ne može pouzdano povezati jedna formula u istom odlomku i poglavlju. Primjeri su dvostruki identifikator odlomka, dvije formule, različito mjesto formule, promjene okolnog teksta ili oblikovanja i prijelaz u samostalnu formulu.

Uspoređuju se vrijednosti na istom mjestu u dvjema verzijama. Iz te dvije snimke ne može se zaključiti je li autor promijenio formulu izravno ili ju je u međuvremenu izbrisao i na njezino mjesto unio novu.
