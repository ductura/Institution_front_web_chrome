# Tablice nakon odbijene promjene

Širine i položaji izraženi su u CSS pikselima. Svaki je prikaz visok 900 px. Snimke prikazuju A1 = 7 i B1 s formulom `=A1*2`. Odluka se otvara tipkom Enter. Esc zatvara usporedbu i vraća fokus na gumb.

| Širina | Tema | Početak mreže po visini prije → poslije | Gumb odluke | Dijalog | Horizontalni preljev prije / poslije / odluka | Slike |
|---|---|---|---|---|---|---|
| 1440 | svijetla | 336.5 → 368.5 | 122 × 32 | 690 × 565.9 | 0 / 0 / 0 | [prije](prije/1440-light.png) [poslije](poslije/1440-light.png) [odluka](odluka/1440-light.png) |
| 1440 | tamna | 336.5 → 368.5 | 122 × 32 | 690 × 565.9 | 0 / 0 / 0 | [prije](prije/1440-dark.png) [poslije](poslije/1440-dark.png) [odluka](odluka/1440-dark.png) |
| 1250 | svijetla | 336.5 → 368.5 | 122 × 32 | 690 × 565.9 | 0 / 0 / 0 | [prije](prije/1250-light.png) [poslije](poslije/1250-light.png) [odluka](odluka/1250-light.png) |
| 1250 | tamna | 336.5 → 368.5 | 122 × 32 | 690 × 565.9 | 0 / 0 / 0 | [prije](prije/1250-dark.png) [poslije](poslije/1250-dark.png) [odluka](odluka/1250-dark.png) |
| 1050 | svijetla | 336.5 → 380.5 | 122 × 44 | 690 × 565.9 | 0 / 0 / 0 | [prije](prije/1050-light.png) [poslije](poslije/1050-light.png) [odluka](odluka/1050-light.png) |
| 1050 | tamna | 336.5 → 380.5 | 122 × 44 | 690 × 565.9 | 0 / 0 / 0 | [prije](prije/1050-dark.png) [poslije](poslije/1050-dark.png) [odluka](odluka/1050-dark.png) |
| 400 | svijetla | 316.5 → 360.5 | 122 × 44 | 400 × 615.3 | 0 / 0 / 0 | [prije](prije/400-light.png) [poslije](poslije/400-light.png) [odluka](odluka/400-light.png) |
| 400 | tamna | 316.5 → 360.5 | 122 × 44 | 400 × 615.3 | 0 / 0 / 0 | [prije](prije/400-dark.png) [poslije](poslije/400-dark.png) [odluka](odluka/400-dark.png) |
| 390 | svijetla | 316.5 → 360.5 | 122 × 44 | 390 × 615.3 | 0 / 0 / 0 | [prije](prije/390-light.png) [poslije](poslije/390-light.png) [odluka](odluka/390-light.png) |
| 390 | tamna | 316.5 → 360.5 | 122 × 44 | 390 × 615.3 | 0 / 0 / 0 | [prije](prije/390-dark.png) [poslije](poslije/390-dark.png) [odluka](odluka/390-dark.png) |
| 360 | svijetla | 344.6 → 360.5 | 122 × 44 | 360 × 615.3 | 0 / 0 / 0 | [prije](prije/360-light.png) [poslije](poslije/360-light.png) [odluka](odluka/360-light.png) |
| 360 | tamna | 344.6 → 360.5 | 122 × 44 | 360 × 615.3 | 0 / 0 / 0 | [prije](prije/360-dark.png) [poslije](poslije/360-dark.png) [odluka](odluka/360-dark.png) |

U oba prikaza mreža i unos formule zadržavaju iste dimenzije, boje, veličinu pisma i visinu retka.

Uzor su [oporavak prezentacija](../../../packages/app/src/host/slides/editor/SlidesWork.tsx) i [zajednički dijalog za nepreuzete promjene](../../../src/components/editor/UndeliveredDialog.module.css). Tablice koriste iste komponente Dialog, OglInfoBox, OglEntry i DiffView. U usporedbi su naziv i dimenzije lista, adrese, sadržaj i formule promijenjenih ćelija. Na početku je bila vidljiva samo poruka s uputom za ponovno učitavanje.

## Izračunati stilovi

| Dio | Tema | Veličina pisma | Visina retka | Tekst | Pozadina |
|---|---|---|---|---|---|
| Mreža | svijetla | 16.5px | 28.05px | rgb(36, 36, 34) | rgba(0, 0, 0, 0) |
| Mreža | tamna | 16.5px | 28.05px | rgb(36, 36, 34) | rgba(0, 0, 0, 0) |
| Polje formule | svijetla | 16.5px | 28.05px | rgb(36, 36, 34) | rgb(239, 237, 231) |
| Polje formule | tamna | 16.5px | 28.05px | rgb(36, 36, 34) | rgb(239, 237, 231) |
| Gumb za usporedbu | svijetla | 13.5px | 14.85px | rgb(247, 243, 234) | rgb(42, 40, 34) |
| Gumb za usporedbu | tamna | 13.5px | 14.85px | rgb(252, 251, 248) | rgb(128, 101, 41) |
| Usporedba | svijetla | 15px | 22.2px | rgb(34, 35, 31) | rgb(250, 249, 246) |
| Usporedba | tamna | 15px | 22.2px | rgb(246, 245, 240) | rgb(25, 26, 26) |

Snimke prikazuju ogledni studentski rad nakon odgovora 422 u Chromiumu. Svijetla podloga papira ostaje i u tamnoj temi. Usporedba je otvorena bez potvrde odluke. Testovi u [sheet-grid.spec.ts](../../../packages/app/e2e/sheet-grid.spec.ts) obuhvaćaju klik, tipkovnicu, povratak fokusa nakon Esc i oba izričita izbora.
