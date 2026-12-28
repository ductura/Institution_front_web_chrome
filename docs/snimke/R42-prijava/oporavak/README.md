# R-42 · povratak istog odlomka nakon oporavka

Na lokalnom sustavu student je predao ogledni rad nakon dvaju odgovora 422 i odabira „Zadrži moj tekst”. U istom potpisanom zapisu preglednik je prijavio prekid prije prikazane promjene **5**. Promjene 5, 6 i 7 pripadaju istom događaju u odsječku 3, s oznakom redoslijeda 5. Na promjeni 6 nema izvornog identifikatora odlomka. Vraća se na promjeni **7** uz tekst „U vrtu raste stablo. Procvjetalo je.”

U obje uloge otvoriti povijest tog odlomka. U pitanjima i pri označavanju dvaju mjesta na traci pratiti riječ „Procvjetalo” prema stanju odlomka istog identifikatora. Na promjeni 6 riječ se vidi u privremenom bloku. Pri sužavanju prema odlomku oba nalaza vode na promjenu 7. Prije ispravka izostala je prijava. Nakon ispravka nalaz zadržava broj 7, navodi izvornu prijavu prije 5 i objašnjava zašto točan trenutak nije poznat.

Prije je korištena integracijska izgradnja `yJ2qB7XXE-fo-exyd1sHg` s četiri izmjene na `35b4c47a`, uključujući R-42 na `cf01b593`. Poslije je korištena izgradnja `DXp-SBdImVXQNuIb-JyF9` grane R-42 na `4519bf44`. Izgradnje se razlikuju i izvan R-42. Usporedba obuhvaća nalaz za istu predaju u obje uloge.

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

Mjere su očitane funkcijom `getComputedStyle` za svaku širinu i temu. [Odobreni prozor reprodukcije](https://github.com/ductura/.github/blob/35b3386b2b6656383099b9cffdf5d4da3e7bc539/prototipovi/reprodukcija-izgled/reprodukcija.html) daje stil dijaloga. Uzor ne prikazuje nalaz sužavanja. Njegov tekst i donja traka uspoređeni su s postojećim prikazom u aplikaciji. Vrijednosti širine, obruba, tipografije i boja u nastavku jednake su u obje teme osim gdje je tema posebno navedena.

| Mjera | Uzor | Prije | Poslije |
|---|---|---|---|
| Širina dijaloga na 390 px | 366 px | 354 px | 354 px |
| Širina dijaloga na 400 px | 376 px | 364 px | 364 px |
| Širina dijaloga na 1050, 1250 i 1440 px | 460 px | 460 px | 460 px |
| Polumjer kutova, debljina obruba | 10 i 1 px | 10 i 1 px | 10 i 1 px |
| Tamna tema, podloga i slova dijaloga | `#222323`, `#f6f5f0` | `#222323`, `#f6f5f0` | `#222323`, `#f6f5f0` |
| Tamna tema, obrub dijaloga | `#393a38` | `#41413f` | `#41413f` |
| Svijetla tema, podloga, slova i obrub dijaloga | `#faf9f6`, `#22231f`, `#d6d4cb` | `#faf9f6`, `#22231f`, `#d6d4cb` | `#faf9f6`, `#22231f`, `#d6d4cb` |
| Tekst nalaza u oba prikaza, veličina, visina retka i debljina | Nije zadano | 15,04 px, 21,808 px, 400 | 15,04 px, 21,808 px, 400 |
| Širina donje trake | Nije zadano | Širina zaslona | Širina zaslona |

Dijalog je na uskim zaslonima 12 px uži nego u uzoru, a tamni je obrub svjetliji. Obje su razlike postojale prije ispravka. U svim parovima tekst nalaza stane u dostupni prostor bez vodoravnog pomicanja.
