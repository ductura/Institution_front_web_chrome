# Ductura 2.2 · Interakcije i kretanje

## Polazište
Odobrene zadane vrijednosti 2.1 za sve uloge i rute nalaze se u [registru](./design-rules.json). Ductura plava, font Ductura, dvobojne ikone, zadani razmak i zadana gustoća. Osobni odabiri ostaju. Prijedlozi 2.2 testiraju se u B. A ostaje referenca. Prijenos u aplikaciju ide zasebno.

## Neovisni izbori u Izgledu → Interakcije i kretanje

Prvi stupac izbora prati Moje zadatke. Vrijednosti su prijedlozi do odobrenja. Trajanja su u milisekundama. Svaki redak ima svoj pregled i vraćanje na zadano.

| Postavka | Preporuka | Ostali izbori |
|---|---|---|
| Isticanje retka | Blago, 10 % boje naglaska | Diskretno 6 %, izraženo 16 % |
| Prelazak mišem | 180 | 0, 120, 240 |
| Pritisak i dodir | Promjena nijanse 120 | Trenutačno, 80, 160 |
| Fokus tipkovnice | Prsten 2 px | 3 px, visok kontrast |
| Prekidač | Klizanje 260 | 0, 160, 340 |
| Izbornici i odjeljci | 220 | 0, 140, 300 |
| Zamjena sadržaja | 250 | 0, 160, 320 |
| Dijalozi i paneli | 280 | 0, 180, 360 |
| Promjena rasporeda | 320 | 0, 200, 400 |
| Kretanje | Prati sustav | Smanjeno, isključeno |

## Redoslijed rada

1. Popisati postojeće prijelaze i objediniti trajanja. Odaziv počinje odmah. Prekinuti prijelaz pri brzom ponovnom odabiru. Smanjeno kretanje sustava ima prednost.
2. Uskladiti tekstualne radnje, retke i kartice (G01, G21). Tekst mijenja samo boju. Aktivni rok zadržava podlogu bez lijeve crte. Neaktivne kontrole ne reagiraju. Tražilica i zaglavlje miruju.
3. Provjeriti dodir i tipkovnicu (G31, G46). Mete najmanje 44 × 44 px, vidljiv fokus, bez dvostrukog pokretanja. Status mora biti razumljiv i bez animacije.
4. Uskladiti sklopive odjeljke, prekidače i prijelaze (G19). Trokut prati otvorenost. Fokus i aktivna kontrola ostaju vidljivi. Konstrukcija dijaloga pripada fazi 2.3.
5. Ugraditi pojedinačne preglede u Izgled (G23, G35). Pregled ima prekid i povratak. Samo namjenski pregled izgleda privremeno mijenja prikaz prelaskom miša. Filtri mijenjaju rezultate tek potvrđenim odabirom.
6. Pilotirati na Mojim zadacima, u Filtrima, Obavijestima i Izgledu. Provjeriti teme, sve primjenjive uloge i širine 390, 820 i 1440 px. Proširiti provjeru na katalog ruta i otvorene podekrane.

## Uvjeti prihvaćanja

Svaka radnja radi bez miša. Brzo uzastopno otvaranje i povratak čuvaju fokus, unos i položaj. Nema treperenja ni neželjenog pomaka. Svaka postavka ostavlja ostale izbore netaknutima. Zabilježiti provjereno, blokirano i neprimjenjivo zasebno za svaku rutu. Zeleni CI i pregled prethode prijenosu.
