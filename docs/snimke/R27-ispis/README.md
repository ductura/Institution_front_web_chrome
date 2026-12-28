# R-27 · Važna mjesta na papiru

Pri ispisu na A4 pri 100 % preglednik je mogao uhvatiti vodoravni pomak stranice s položaja na širem zaslonu. Dio objašnjenja i poveznica uz prijavljeni prekid tada su završavali izvan papira. Na stranici nastavnikova pregleda taj je pomak sada isključen za ispis.

## Usporedba

Otvoren je Pregled rada u ljusci aplikacije na kartici Sažetak. Ogledni podaci uključuju jedan prekid koji je prijavio preglednik, bez opaženoga prekida. U ispisu svih kartica traži se redak u odjeljku „Važna mjesta”. Oznaka „izjavljeno” govori odakle dolazi prijava. Ne utvrđuje razlog prekida.

Chromium 156, prikaz zaslona pri dvostrukoj gustoći i odabrana stranica ispisa u 192 dpi. Broj u naslovu poveznice označava stranicu PDF-a. Mjerilo je uvijek 100 %. Riječ je o naredbi za ispis u pregledniku. Preuzimanje zasebnog PDF-a rada ne ulazi u ovu usporedbu.

| Širina | Tema | Zaslon prije | Zaslon poslije | A4 prije | A4 poslije | Cijeli redak prije | Cijeli redak poslije |
| ---: | --- | --- | --- | --- | --- | --- | --- |
| 1440 | Svijetla | [Prije](prije/1440-light.png) | [Poslije](poslije/1440-light.png) | [A4 · 5](prije/1440-light-a4.png) | [A4 · 5](poslije/1440-light-a4.png) | Ne | Da |
| 1440 | Tamna | [Prije](prije/1440-dark.png) | [Poslije](poslije/1440-dark.png) | [A4 · 5](prije/1440-dark-a4.png) | [A4 · 5](poslije/1440-dark-a4.png) | Da | Da |
| 1250 | Svijetla | [Prije](prije/1250-light.png) | [Poslije](poslije/1250-light.png) | [A4 · 5](prije/1250-light-a4.png) | [A4 · 5](poslije/1250-light-a4.png) | Ne | Da |
| 1250 | Tamna | [Prije](prije/1250-dark.png) | [Poslije](poslije/1250-dark.png) | [A4 · 5](prije/1250-dark-a4.png) | [A4 · 5](poslije/1250-dark-a4.png) | Da | Da |
| 1050 | Svijetla | [Prije](prije/1050-light.png) | [Poslije](poslije/1050-light.png) | [A4 · 5](prije/1050-light-a4.png) | [A4 · 5](poslije/1050-light-a4.png) | Da | Da |
| 1050 | Tamna | [Prije](prije/1050-dark.png) | [Poslije](poslije/1050-dark.png) | [A4 · 5](prije/1050-dark-a4.png) | [A4 · 5](poslije/1050-dark-a4.png) | Da | Da |
| 400 | Svijetla | [Prije](prije/400-light.png) | [Poslije](poslije/400-light.png) | [A4 · 5](prije/400-light-a4.png) | [A4 · 5](poslije/400-light-a4.png) | Da | Da |
| 400 | Tamna | [Prije](prije/400-dark.png) | [Poslije](poslije/400-dark.png) | [A4 · 5](prije/400-dark-a4.png) | [A4 · 5](poslije/400-dark-a4.png) | Ne | Da |
| 390 | Svijetla | [Prije](prije/390-light.png) | [Poslije](poslije/390-light.png) | [A4 · 5](prije/390-light-a4.png) | [A4 · 5](poslije/390-light-a4.png) | Da | Da |
| 390 | Tamna | [Prije](prije/390-dark.png) | [Poslije](poslije/390-dark.png) | [A4 · 5](prije/390-dark-a4.png) | [A4 · 5](poslije/390-dark-a4.png) | Ne | Da |

## Izmjerene vrijednosti

Položaj lijevog ruba i širina glavnog sadržaja na zaslonu u CSS pikselima. Na papiru izvorna animacija može pomaknuti cijelu stranicu udesno ili ulijevo. Isti se pomak na zaslonu i dalje primjenjuje.

| Širina | Tema | Lijevi rub prije / poslije | Širina sadržaja prije / poslije | Veličina pisma | Boja teksta |
| ---: | --- | --- | --- | --- | --- |
| 1440 | Svijetla | 396 / 396 | 880 / 880 | 13.5px | rgb(36, 36, 34) |
| 1440 | Tamna | 396 / 396 | 880 / 880 | 13.5px | rgb(244, 242, 236) |
| 1250 | Svijetla | 301 / 301 | 880 / 880 | 13.5px | rgb(36, 36, 34) |
| 1250 | Tamna | 301 / 301 | 880 / 880 | 13.5px | rgb(244, 242, 236) |
| 1050 | Svijetla | 117 / 117 | 880 / 880 | 13.5px | rgb(36, 36, 34) |
| 1050 | Tamna | 117 / 117 | 880 / 880 | 13.5px | rgb(244, 242, 236) |
| 400 | Svijetla | 0 / 0 | 400 / 400 | 13.5px | rgb(36, 36, 34) |
| 400 | Tamna | 0 / 0 | 400 / 400 | 13.5px | rgb(244, 242, 236) |
| 390 | Svijetla | 0 / 0 | 390 / 390 | 13.5px | rgb(36, 36, 34) |
| 390 | Tamna | 0 / 0 | 390 / 390 | 13.5px | rgb(244, 242, 236) |

Pismo glavnog sadržaja je "Ductura UI", sans-serif. Za prolaz su u tekstu ispisa potrebni oba datuma s vremenima, cijeli opis, „Vrsta dokaza: izjavljeno.” i susjedna poveznica „Skoči”. Trenutak snimanja animacije ovisi o pregledniku. Regresijski test stoga zasebno provjerava oba ruba retka na prvom kadru prijelaza.
