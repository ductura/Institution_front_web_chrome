# R-48 · Prazan popis u prikazu „Važna mjesta”

Student uz predaju vidi odakle je stigao tekst i koja su mjesta izdvojena za pregled. U oglednom radu jedan odlomak ima oznaku uvezenog teksta. Sažetak nema zaseban događaj uvoza ni druga mjesta na popisu.

- Prije je pisalo „Nema zabilježenih umetaka, uvoza, praznina ni napomena.” Istodobno je pod „Odakle je tekst” pisalo „Uvezeno 1”.
- Poslije piše „Na ovom popisu nema izdvojenih događaja ni napomena.” Oznaka „Uvezeno 1” ostaje vidljiva u prikazu podrijetla.

Broj uz „Uvezeno” odnosi se na odlomke. Sama oznaka odlomka ne određuje trenutak uvoza. Ovom izmjenom popisu nije dodan događaj ni skok na pretpostavljeni korak.

## Usporedba

Snimke prikazuju isti studentski prozor „Uz predaju” u pregledniku Chromium s izmišljenim podacima u obje teme. U svakoj je provjeri potvrđen i broj uvezenih odlomaka. Na užim prikazima ta je oznaka iznad dijela koji se vidi na snimci.

| Širina i tema | Veličina i debljina slova | Visina retka | Boja | Visina poruke prije i poslije | Snimke |
|---|---|---|---|---|---|
| 360, svijetla | 12.5px / 400 | 18.75px | rgb(99, 100, 91) | 37.50 / 37.50 | [prije](prije-360-light.png) i [poslije](poslije-360-light.png) |
| 360, tamna | 12.5px / 400 | 18.75px | rgb(169, 170, 165) | 37.50 / 37.50 | [prije](prije-360-dark.png) i [poslije](poslije-360-dark.png) |
| 390, svijetla | 12.5px / 400 | 18.75px | rgb(99, 100, 91) | 37.50 / 18.75 | [prije](prije-390-light.png) i [poslije](poslije-390-light.png) |
| 390, tamna | 12.5px / 400 | 18.75px | rgb(169, 170, 165) | 37.50 / 18.75 | [prije](prije-390-dark.png) i [poslije](poslije-390-dark.png) |
| 400, svijetla | 12.5px / 400 | 18.75px | rgb(99, 100, 91) | 18.75 / 18.75 | [prije](prije-400-light.png) i [poslije](poslije-400-light.png) |
| 400, tamna | 12.5px / 400 | 18.75px | rgb(169, 170, 165) | 18.75 / 18.75 | [prije](prije-400-dark.png) i [poslije](poslije-400-dark.png) |
| 1050, svijetla | 12.5px / 400 | 18.75px | rgb(99, 100, 91) | 18.75 / 18.75 | [prije](prije-1050-light.png) i [poslije](poslije-1050-light.png) |
| 1050, tamna | 12.5px / 400 | 18.75px | rgb(169, 170, 165) | 18.75 / 18.75 | [prije](prije-1050-dark.png) i [poslije](poslije-1050-dark.png) |
| 1250, svijetla | 12.5px / 400 | 18.75px | rgb(99, 100, 91) | 18.75 / 18.75 | [prije](prije-1250-light.png) i [poslije](poslije-1250-light.png) |
| 1250, tamna | 12.5px / 400 | 18.75px | rgb(169, 170, 165) | 18.75 / 18.75 | [prije](prije-1250-dark.png) i [poslije](poslije-1250-dark.png) |
| 1440, svijetla | 12.5px / 400 | 18.75px | rgb(99, 100, 91) | 18.75 / 18.75 | [prije](prije-1440-light.png) i [poslije](poslije-1440-light.png) |
| 1440, tamna | 12.5px / 400 | 18.75px | rgb(169, 170, 165) | 18.75 / 18.75 | [prije](prije-1440-dark.png) i [poslije](poslije-1440-dark.png) |

Uzorak je postojeća poruka u odjeljku „Važna mjesta”, oblikovana pravilom `.quiet` iz `origin.module.css`. U obje su teme zadržani Ductura UI, veličina 12,5 CSS piksela, debljina 400, prozirna pozadina i prored 1,5. Visina retka iznosi 18,75 CSS piksela. U pojedinim prikazima nova poruka stane u jedan redak umjesto u dva. Stilovi su ostali isti, a poruka i stranica nemaju vodoravnog prelijevanja.

Uspoređene su zajedničke izgradnje val73 i val75. U prikazu podrijetla tekstova i popisa događaja koristi se isti postojeći izgled. Ovdje je prikazano samo stanje kada je popis prazan.
