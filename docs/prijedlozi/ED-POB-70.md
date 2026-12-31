# ED-POB-70: dvije stranice jedna uz drugu (prijedlog)

## Zašto nije samo CSS
List je jedno uređivo polje (ProseMirror), a prijelomi stranica su umetci u tekstu (`paged/paged-plugin.ts`),
i unutar odlomka. Dva lista usporedno ne mogu se dobiti mrežom bez dijeljenja tog polja.

## Preporuka: „Dvije stranice” kao pregled samo za čitanje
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

## Pitanje
Je li dovoljno da se uz dva lista samo čita (tipka se u jednom listu)?
