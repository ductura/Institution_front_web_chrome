# R-63 · Pretpregled oblikovanja

U priči otvorite rubriku „Crta promjena s oznakama”. U oglednom radu prva promjena unosi „U knjižnici”, druga podebljava početno slovo, a treća dovršava rečenicu. Za drugu promjenu prije je pisalo „Stanje prije prve promjene”. Sada piše „Oblikovanje”. Položaj reprodukcije ostaje na prvoj promjeni dok se pregleda druga.

Snimke prikazuju cijeli vidljivi dio aplikacije u Chromiumu pri gustoći 2×. Student na zaslonima 390 × 844 i 400 × 844 drži prst na sredini trake, a nastavnik na zaslonima 1050 × 900, 1250 × 900 i 1440 × 900 postavlja pokazivač na isto mjesto. Dugi dodir i njegovo otpuštanje te odmicanje pokazivača ostavljaju klizač na indeksu 0. Strelica udesno bira sljedeću promjenu.

## Usporedba izmjerenih stilova

[Uzor reprodukcije](https://github.com/ductura/.github/blob/aae844499995c079b8852ea42badf6451b7246cc/prototipovi/reprodukcija-izgled/izvor/stil.css) prikazuje glavnu traku. Za usporedbu su u zasebnoj stranici iste širine i teme izmjereni element `.traka` i klizač prema tom CSS-u. U aplikaciji je ovo dodatna crta u priči. Tablica prikazuje visine trake i klizača te širinu pretpregleda u CSS pikselima. Sve su mjere aplikacije jednake prije i poslije.

| Širina | Tema | Uzor, traka / klizač | Priča, traka / klizač | Pretpregled | Prije | Poslije |
| ---: | --- | --- | --- | --- | --- | --- |
| 390 | svijetla | 34px / 32px | 44px / 44px | 244.359px | [prije](prije-390-svijetla.png) | [poslije](poslije-390-svijetla.png) |
| 390 | tamna | 34px / 32px | 44px / 44px | 244.359px | [prije](prije-390-tamna.png) | [poslije](poslije-390-tamna.png) |
| 400 | svijetla | 34px / 32px | 44px / 44px | 244.359px | [prije](prije-400-svijetla.png) | [poslije](poslije-400-svijetla.png) |
| 400 | tamna | 34px / 32px | 44px / 44px | 244.359px | [prije](prije-400-tamna.png) | [poslije](poslije-400-tamna.png) |
| 1050 | svijetla | 52px / 32px | 46px / 46px | 330px | [prije](prije-1050-svijetla.png) | [poslije](poslije-1050-svijetla.png) |
| 1050 | tamna | 52px / 32px | 46px / 46px | 330px | [prije](prije-1050-tamna.png) | [poslije](poslije-1050-tamna.png) |
| 1250 | svijetla | 52px / 32px | 46px / 46px | 330px | [prije](prije-1250-svijetla.png) | [poslije](poslije-1250-svijetla.png) |
| 1250 | tamna | 52px / 32px | 46px / 46px | 330px | [prije](prije-1250-tamna.png) | [poslije](poslije-1250-tamna.png) |
| 1440 | svijetla | 52px / 32px | 46px / 46px | 330px | [prije](prije-1440-svijetla.png) | [poslije](poslije-1440-svijetla.png) |
| 1440 | tamna | 52px / 32px | 46px / 46px | 330px | [prije](prije-1440-tamna.png) | [poslije](poslije-1440-tamna.png) |

Razlika visina prema glavnoj traci postoji od prije. Uzor za dodatnu crtu nema odgovarajući zaseban pretpregled. Njegovi zatečeni stilovi ostaju jednaki u obje teme. Polumjer kutova je 9 px, unutarnji odmak 14 px okomito i 16 px vodoravno, slova 15,36 px uz prored od 23,5008 px, oznaka 12,64 px uz debljinu 500. Boja slova je #25251f, oznake #5f6057 i podloge #fcfbf7. Pozadina ljuske je #f3f2ee u svijetloj i #191a1a u tamnoj temi. Pretpregled u svim snimkama stane u vidljivi dio stranice bez vodoravnog prelijevanja.

Prije je korištena zajednička izgradnja `Apf8Nbs5SG3hITajElmlr` na f9a9d832 s dodatnim promjenama, a poslije lokalna izgradnja `jCeDFAoqvjtu0oKJ1XSbK` na a94c7f96 s izmjenom iz 13a9db63. Izvor trake, CSS modul i datoteka poruka iz zajedničke izgradnje podudaraju se bajt po bajt s osnovicom a94c7f96. Okolni dijelovi aplikacije mogu se razlikovati. Podaci su izmišljeni, dodir simuliran u pregledniku.
