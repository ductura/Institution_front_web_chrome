# ED-POB-70: dvije stranice jedna uz drugu

## Zašto nije samo CSS
List je jedno uređivo polje (ProseMirror), a prijelomi stranica su umetci u tekstu (`paged/paged-plugin.ts`),
i unutar odlomka. Dva lista usporedno ne mogu se dobiti mrežom bez dijeljenja tog polja.

## „Dvije stranice” kao pregled samo za čitanje
- Izbor uz „List podijeljen na stranice”, ponuđen od 1250 px širine.
- Crta po dva lista u redu iz istih izmjerenih prijeloma: kopija lista izrezana na visinu stranice,
  smanjena da par stane bez vodoravnog pomicanja. Crtaju se samo stranice blizu zaslona.
- Uređivač ostaje učitan i nepromijenjen, pa kursor, poništavanje i zapis rada ostaju isti.
- Pri ulasku se prikaže stranica koja je bila na zaslonu; „Natrag na pisanje” vraća isto mjesto i kursor.
- Klik na stranicu zatvara pregled i stavlja kursor na to mjesto.

## Druga mogućnost: tipkanje u oba lista
Stupci preglednika ili preslagivanje uređivača. Stupci sami lome tekst, drukčije od izmjerenih stranica
i od izvoza, a diraju i držanje mjesta, zumiranje i dugačka poglavlja. Znatno veće i rizičnije.

## Veličina
Oko 300 redaka koda i testova, jedan PR.

## Odluka
Pregled samo za čitanje, tipka se u jednom listu (orkestrator, 31. 12. 2026.). Izvedeno u `paged/TwoPages.tsx`.
