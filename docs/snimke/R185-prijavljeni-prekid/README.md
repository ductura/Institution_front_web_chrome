# R-185 · Prijava prekida u odabranoj priči

Nastavnik je odabrao promjene 2, 3 i 4 od ukupno šest. **Prije promjene 3** preglednik je prijavio da dio koraka nije zaprimljen. **Između 3 i 4** u zapisu postoji zaseban opaženi prekid. Nakon popravka vide se oba retka. Oznaka „izjavljeno” stoji uz prijavu, a „opaženo” uz pojedine promjene. Broj odabranih promjena ostao je tri.

## Usporedba u ljusci aplikacije

Cijeli vidljivi zaslon nakon pomicanja na promjenu 3, Chromium, dvostruka gustoća piksela. Podaci i korisnik su izmišljeni. Na mobitelu se zaglavlje ljuske pomiče izvan vidljivog područja zajedno s početkom stranice. Snimke nisu izrezane.

| Zaslon u CSS pikselima | Tamna prije | Tamna poslije | Svijetla prije | Svijetla poslije |
|---|---|---|---|---|
| 390 × 844 | [Prije](prije-390-tamna.png) | [Poslije](poslije-390-tamna.png) | [Prije](prije-390-svijetla.png) | [Poslije](poslije-390-svijetla.png) |
| 400 × 844 | [Prije](prije-400-tamna.png) | [Poslije](poslije-400-tamna.png) | [Prije](prije-400-svijetla.png) | [Poslije](poslije-400-svijetla.png) |
| 1050 × 900 | [Prije](prije-1050-tamna.png) | [Poslije](poslije-1050-tamna.png) | [Prije](prije-1050-svijetla.png) | [Poslije](poslije-1050-svijetla.png) |
| 1250 × 900 | [Prije](prije-1250-tamna.png) | [Poslije](poslije-1250-tamna.png) | [Prije](prije-1250-svijetla.png) | [Poslije](poslije-1250-svijetla.png) |
| 1440 × 900 | [Prije](prije-1440-tamna.png) | [Poslije](poslije-1440-tamna.png) | [Prije](prije-1440-svijetla.png) | [Poslije](poslije-1440-svijetla.png) |

## Izračunati stilovi

[Odobreni izgled reprodukcije od 26. prosinca](https://github.com/ductura/.github/tree/131874dccf92d797935ddaf3dcf46b9c9111c781/docs/plan/izgled-a) prikazuje zatvoreni redak „Nastanak rada kao tekst i tablica”. Za taj redak mjere su očitane funkcijom `getComputedStyle` na uzorku iz `uzorak.css` i `reprodukcija.css`, a u aplikaciji na stvarnom naslovu priče, njegovu spremniku i ćelijama prekida. Uzor ne prikazuje otvorenu tablicu i nema zasebnu svijetlu paletu. Za unutrašnjost tablice usporedni redak je postojeći opaženi prekid u istoj temi.

| Mjera | Uzor | Prije | Poslije |
|---|---|---|---|
| Naslov priče, najmanja visina, veličina slova, debljina | 56 px, 15,5 px, 550 | 56 px, 15,5 px, 550 | 56 px, 15,5 px, 550 |
| Podloga, tamna | `#191a1a` | `#191a1a` | `#191a1a` |
| Crta među stavkama, tamna | 1 px `#393a38` | 1 px `#393a38` | 1 px `#393a38` |
| Crta iznad prvog retka dopuna, tamna | 1 px `#555652` | 1 px `#393a38` | 1 px `#393a38` |
| Podloga i crta među stavkama, svijetla | Nisu zadane | `#f3f2ee`, 1 px `#242422` na 16 % | `#f3f2ee`, 1 px `#242422` na 16 % |
| Lijevi unutarnji odmak sadržaja na 390 i 400 px | 18 px | 16 px | 16 px |
| Lijevi unutarnji odmak sadržaja na 1050, 1250 i 1440 px | 48 px | 24 px | 24 px |
| Prekid, slova, debljina i visina retka | Otvoreni redak nije zadan | 13,5 px, 400, 20,25 px | 13,5 px, 400, 20,25 px |
| Prekid, boja teksta u tamnoj i svijetloj temi | Otvoreni redak nije zadan | `#f4f2ec`, `#242422` | `#f4f2ec`, `#242422` |
| Unutarnji odmak ćelije prekida na 390 i 400 px | Otvoreni redak nije zadan | 2 px gore i dolje, 0 bočno | 2 px gore i dolje, 0 bočno |
| Unutarnji odmak ćelije prekida na većim širinama | Otvoreni redak nije zadan | 6 px gore i dolje, 8 px desno, 0 lijevo | 6 px gore i dolje, 8 px desno, 0 lijevo |

Odmak je mjeren u `.wrap` uzora i u `main` ljuske, bez širine bočne trake. Razlike u odmaku i boji crte iznad dopuna postojale su prije ove izmjene. Prijava koristi isti stil kao opaženi prekid, s prozirnom podlogom ćelije.

## Postupak

1. U nastavničkoj reprodukciji otvoriti priču tipkom Enter. Na promjeni 3 pritisnuti Enter i provjeriti da se otvorila promjena 3 od 6.
2. Tipkom Esc vratiti se na istu promjenu i provjeriti fokus. Kliknuti „Ispiši odabrani dio” i označiti promjene 2, 3 i 4.
3. Pomaknuti promjenu 3 u sredinu prozora. Provjeriti da je cijeli tekst opaženog prekida vidljiv i da je nakon izmjene istodobno vidljiva cijela prijava. Ponoviti u obje teme na svakoj širini. Nema vodoravnog prelijevanja stranice.

Prije je korištena izgradnja `0b0526d3`, poslije `5bbadc8c`. Promjena se vidi na istom oglednom zapisu u obje izgradnje.
