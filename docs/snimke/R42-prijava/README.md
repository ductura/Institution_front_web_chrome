# R-42 · prijava preglednika pri traženju promjene odlomka

U oglednom zapisu prijava se odnosi na korake prije promjene **4**, koja mijenja drugi odlomak. U prvom odlomku posljednje poznato stanje prije prijave je „Knjižnica u Zagrebu”. U promjeni **5** zabilježeno je „Knjižnica u Zagrebu prema anketi”. Oba načina sužavanja prikazuju poznata stanja i ograničenje pri određivanju trenutka promjene.

## Snimke

Chromium u ljusci aplikacije, dvostruka gustoća piksela, bez izrezivanja. Na mobitelu je prikazan student, na većim širinama nastavnik. U stupcima „Pitanja” nalaz je u prozoru odlomka. U stupcima „Traka” čitatelj je označio dva mjesta na traci i suzio raspon.

| Zaslon | Tema | Pitanja prije | Pitanja poslije | Traka prije | Traka poslije |
|---|---|---|---|---|---|
| 390 × 844 | tamna | [Prije](pitanja-prije-390-tamna.png) | [Poslije](pitanja-poslije-390-tamna.png) | [Prije](traka-prije-390-tamna.png) | [Poslije](traka-poslije-390-tamna.png) |
| 390 × 844 | svijetla | [Prije](pitanja-prije-390-svijetla.png) | [Poslije](pitanja-poslije-390-svijetla.png) | [Prije](traka-prije-390-svijetla.png) | [Poslije](traka-poslije-390-svijetla.png) |
| 400 × 844 | tamna | [Prije](pitanja-prije-400-tamna.png) | [Poslije](pitanja-poslije-400-tamna.png) | [Prije](traka-prije-400-tamna.png) | [Poslije](traka-poslije-400-tamna.png) |
| 400 × 844 | svijetla | [Prije](pitanja-prije-400-svijetla.png) | [Poslije](pitanja-poslije-400-svijetla.png) | [Prije](traka-prije-400-svijetla.png) | [Poslije](traka-poslije-400-svijetla.png) |
| 1050 × 900 | tamna | [Prije](pitanja-prije-1050-tamna.png) | [Poslije](pitanja-poslije-1050-tamna.png) | [Prije](traka-prije-1050-tamna.png) | [Poslije](traka-poslije-1050-tamna.png) |
| 1050 × 900 | svijetla | [Prije](pitanja-prije-1050-svijetla.png) | [Poslije](pitanja-poslije-1050-svijetla.png) | [Prije](traka-prije-1050-svijetla.png) | [Poslije](traka-poslije-1050-svijetla.png) |
| 1250 × 900 | tamna | [Prije](pitanja-prije-1250-tamna.png) | [Poslije](pitanja-poslije-1250-tamna.png) | [Prije](traka-prije-1250-tamna.png) | [Poslije](traka-poslije-1250-tamna.png) |
| 1250 × 900 | svijetla | [Prije](pitanja-prije-1250-svijetla.png) | [Poslije](pitanja-poslije-1250-svijetla.png) | [Prije](traka-prije-1250-svijetla.png) | [Poslije](traka-poslije-1250-svijetla.png) |
| 1440 × 900 | tamna | [Prije](pitanja-prije-1440-tamna.png) | [Poslije](pitanja-poslije-1440-tamna.png) | [Prije](traka-prije-1440-tamna.png) | [Poslije](traka-poslije-1440-tamna.png) |
| 1440 × 900 | svijetla | [Prije](pitanja-prije-1440-svijetla.png) | [Poslije](pitanja-poslije-1440-svijetla.png) | [Prije](traka-prije-1440-svijetla.png) | [Poslije](traka-poslije-1440-svijetla.png) |

## Izračunati stilovi

Mjere su očitane funkcijom `getComputedStyle` za svaku širinu i temu. [Odobreni prozor reprodukcije](https://github.com/ductura/.github/blob/35b3386b2b6656383099b9cffdf5d4da3e7bc539/prototipovi/reprodukcija-izgled/reprodukcija.html) daje stil dijaloga i zaglavlja. Uzor ne prikazuje nalaz sužavanja. Njegov tekst i donja traka uspoređeni su s postojećim prikazom u aplikaciji. Vrijednosti širine, obruba, tipografije i boja u nastavku jednake su u obje teme osim gdje je tema posebno navedena.

| Mjera | Uzor | Prije | Poslije |
|---|---|---|---|
| Širina dijaloga na 390 px | 366 px | 354 px | 354 px |
| Širina dijaloga na 400 px | 376 px | 364 px | 364 px |
| Širina dijaloga na 1050, 1250 i 1440 px | 460 px | 460 px | 460 px |
| Polumjer kutova, debljina obruba, veličina naslova | 10, 1 i 21 px | 10, 1 i 21 px | 10, 1 i 21 px |
| Tamna tema, podloga i slova dijaloga | `#222323`, `#f6f5f0` | `#222323`, `#f6f5f0` | `#222323`, `#f6f5f0` |
| Tamna tema, obrub dijaloga | `#393a38` | `#41413f` | `#41413f` |
| Svijetla tema, podloga, slova i obrub dijaloga | `#faf9f6`, `#22231f`, `#d6d4cb` | `#faf9f6`, `#22231f`, `#d6d4cb` | `#faf9f6`, `#22231f`, `#d6d4cb` |
| Tekst nalaza u oba prikaza, veličina, visina retka i debljina | Nije zadano | 15,04 px, 21,808 px, 400 | 15,04 px, 21,808 px, 400 |
| Najmanja visina gumba uz nalaz | Nije zadano | 44 px | 44 px |

U aplikaciji je na dvije uže širine dijalog uži za 12 px od zadanog u uzoru. Tamni obrub razlikuje se od uzora. Obje su razlike postojale prije izmjene.

## Postupak i opseg

1. Na promjeni 7 otvoriti prvi odlomak tipkom Enter. Odabrati „Pronađi trenutak promjene” i pratiti riječ „anketi”. Rezultat vodi na promjenu 5.
2. Otvoriti prikazanu promjenu, ponovno otvoriti odlomak i odabrati „Označi dva mjesta na traci”. Označiti kasnije stanje, tipkom Home otići na početak odlomka i sužavati do promjene 5. Esc zatvara sužavanje i ostavlja reprodukciju otvorenom.
3. Usporediti poznati tekst i obavijest u oba nalaza. Obavijest se odnosi na prijavu preglednika, bez zaključka o uzroku ili broju nezaprimljenih koraka.

Prije je korištena integracijska izgradnja `MwfnFy0CCv4UX5WE29TkL` s polazištem `012e93d8` i dodatnim izmjenama #3522, #3535 i #3536. Poslije je korištena izgradnja `QF3BmHil4hc4rFqyc2B6z` grane R-42 na polazištu `012e93d8`. Usporedba se odnosi na prikazani nalaz u istom oglednom zapisu. Izgradnje se razlikuju i izvan R-42.
