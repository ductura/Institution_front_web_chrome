# R-185 · odabir promjene iz istog događaja nakon oporavka

Student je na lokalnom sustavu predao ogledni rad nakon što je odabrao „Zadrži moj tekst”. Preglednik je prijavio da dio koraka prije prikazane promjene **5** nije zaprimljen. Promjene 5, 6 i 7 dio su istog događaja u odsječku 3, s oznakom redoslijeda 5. U priči svaka ima svoj redak. Promjena 8 pripada idućem događaju.

U priči otvoriti „Ispiši odabrani dio”, odabrati samo 7 i zatim „Ispiši odabrano”. U odabiru se i prije i poslije vidi izvorna prijava prije 5. Prije ispravka izostala je iz ispisa. Sada u ispisu stoji jednom, a broj odabranih promjena ostaje jedan. Uz nju se vidi odabrani tekst „U vrtu raste stablo. Procvjetalo je.”. Neodabrani retci 5 i 6 izostaju.

## Usporedba

Chromium na dvostrukoj gustoći piksela. U ljusci je priča pomaknuta na odabranu promjenu. Prikaz ispisa uz nju koristi pravila preglednika za medij ispisa. Papir ostaje bijel u obje teme. Prikazan je cijeli vidljivi zaslon bez izrezivanja. Student je na užim zaslonima, nastavnik na širim. Imena i rad su ogledni.

| Zaslon | Tema | Odabir prije | Odabir poslije | Ispis prije | Ispis poslije |
|---|---|---|---|---|---|
| 390 × 844 | tamna | [Prije](odabir-prije-390-tamna.png) | [Poslije](odabir-poslije-390-tamna.png) | [Prije](ispis-prije-390-tamna.png) | [Poslije](ispis-poslije-390-tamna.png) |
| 390 × 844 | svijetla | [Prije](odabir-prije-390-svijetla.png) | [Poslije](odabir-poslije-390-svijetla.png) | [Prije](ispis-prije-390-svijetla.png) | [Poslije](ispis-poslije-390-svijetla.png) |
| 400 × 844 | tamna | [Prije](odabir-prije-400-tamna.png) | [Poslije](odabir-poslije-400-tamna.png) | [Prije](ispis-prije-400-tamna.png) | [Poslije](ispis-poslije-400-tamna.png) |
| 400 × 844 | svijetla | [Prije](odabir-prije-400-svijetla.png) | [Poslije](odabir-poslije-400-svijetla.png) | [Prije](ispis-prije-400-svijetla.png) | [Poslije](ispis-poslije-400-svijetla.png) |
| 1050 × 900 | tamna | [Prije](odabir-prije-1050-tamna.png) | [Poslije](odabir-poslije-1050-tamna.png) | [Prije](ispis-prije-1050-tamna.png) | [Poslije](ispis-poslije-1050-tamna.png) |
| 1050 × 900 | svijetla | [Prije](odabir-prije-1050-svijetla.png) | [Poslije](odabir-poslije-1050-svijetla.png) | [Prije](ispis-prije-1050-svijetla.png) | [Poslije](ispis-poslije-1050-svijetla.png) |
| 1250 × 900 | tamna | [Prije](odabir-prije-1250-tamna.png) | [Poslije](odabir-poslije-1250-tamna.png) | [Prije](ispis-prije-1250-tamna.png) | [Poslije](ispis-poslije-1250-tamna.png) |
| 1250 × 900 | svijetla | [Prije](odabir-prije-1250-svijetla.png) | [Poslije](odabir-poslije-1250-svijetla.png) | [Prije](ispis-prije-1250-svijetla.png) | [Poslije](ispis-poslije-1250-svijetla.png) |
| 1440 × 900 | tamna | [Prije](odabir-prije-1440-tamna.png) | [Poslije](odabir-poslije-1440-tamna.png) | [Prije](ispis-prije-1440-tamna.png) | [Poslije](ispis-poslije-1440-tamna.png) |
| 1440 × 900 | svijetla | [Prije](odabir-prije-1440-svijetla.png) | [Poslije](odabir-poslije-1440-svijetla.png) | [Prije](ispis-prije-1440-svijetla.png) | [Poslije](ispis-poslije-1440-svijetla.png) |

## Izračunati stilovi

[Odobreni uzor](https://github.com/ductura/.github/tree/131874dccf92d797935ddaf3dcf46b9c9111c781/docs/plan/izgled-a) prikazuje zatvoreni redak priče. Za njega su korištena [ranija mjerenja uzora](../../R185-prijavljeni-prekid/README.md). U aplikaciji su ispitani naslov, spremnik i ćelije pomoću `getComputedStyle`. Za otvorenu tablicu i papir, koje uzor ne prikazuje, uspoređene su iste ćelije u obje izgradnje.

| Mjera | Uzor | Prije | Poslije |
|---|---|---|---|
| Naslov priče, najmanja visina, slova i debljina | 56 px, 15,5 px, 550 | 56 px, 15,5 px, 550 | 56 px, 15,5 px, 550 |
| Podloga u tamnoj i svijetloj temi | `#191a1a`, druga tema nije zadana | `#191a1a`, `#f3f2ee` | `#191a1a`, `#f3f2ee` |
| Odmak sadržaja na uskom i širokom zaslonu | 18 i 48 px | 16 i 24 px | 16 i 24 px |
| Slova prijave u priči, veličina i debljina | Nije zadano | 13,5 px, 400 | 13,5 px, 400 |
| Boja teksta prijave u tamnoj i svijetloj temi | Nije zadano | `#f4f2ec`, `#242422` | `#f4f2ec`, `#242422` |
| Odabrani tekst na papiru, slova i visina retka | Nije zadano | 13,5 i 20,25 px | 13,5 i 20,25 px |
| Redak prijave na papiru | Nije zadano | Izostao | Crna slova, 13,5 px, obrub 1 px |

Prije je korištena integracijska izgradnja `yJ2qB7XXE-fo-exyd1sHg` s četiri zahvata na `35b4c47a`, uključujući R-185 na `5b08c3ef`. Poslije je korištena izgradnja `mMq4aiYJ5T17m7tm3BG6V` grane R-185. Sustav u obje uloge potvrđuje istu predaju. Izgradnje se razlikuju izvan R-185 pa se usporedba odnosi na opisani odabir i ispis.
