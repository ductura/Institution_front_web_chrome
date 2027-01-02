# Ductura 2.2 · Interakcije i kretanje

## Polazište
Odobrene zadane vrijednosti 2.1 za sve uloge i rute nalaze se u [registru](./design-rules.json). Ductura plava, font Ductura, dvobojne ikone, zadani razmak i zadana gustoća. Osobni odabiri ostaju. Prijedlozi 2.2 testiraju se u B. A ostaje referenca. Prijenos u aplikaciju ide zasebno.

## Neovisni izbori u Izgledu → Interakcije i kretanje

Preporuka je uvijek prva i prati Moje zadatke. Ostali izbori mogu se prikazati pod „Više opcija”. Vrijednosti su prijedlozi do odobrenja. Trajanja su u milisekundama. Svaki redak ima svoj pregled i vraćanje na zadano.

| Postavka | Preporuka | Ostali izbori |
|---|---|---|
| Stil animacije | Ductura Original | Smooth, Minimal, Fluid, Spring, Fade, Slide, Scale, Instant |
| Isticanje retka | Blago, 10 % boje naglaska | 4 %, 6 %, 8 %, 12 %, 14 %, 16 %, 18 %, 20 % |
| Prelazak mišem | 180 | 0, 80, 100, 120, 150, 210, 240, 300 |
| Pritisak i dodir | Promjena nijanse 120 | 0, 50, 70, 90, 100, 140, 160, 200 |
| Fokus tipkovnice | Prsten 2 px | Prsten 3 ili 4 px, dvostruki obrub 2, 3 ili 4 px, visok kontrast 2, 3 ili 4 px |
| Prekidač | Klizanje 260 | 0, 100, 140, 180, 220, 300, 340, 400 |
| Izbornici i odjeljci | 220 | 0, 100, 140, 180, 200, 260, 300, 360 |
| Zamjena sadržaja | 250 | 0, 100, 140, 180, 220, 280, 320, 400 |
| Dijalozi i paneli | 280 | 0, 120, 160, 200, 240, 320, 360, 420 |
| Promjena rasporeda | 320 | 0, 120, 160, 200, 260, 360, 400, 480 |
| Kretanje | Prati sustav | Smanjeno, isključeno |

Nula isključuje prijelaz i zadržava vidljivu promjenu stanja. Fokus se uvijek vidi. Postavka kretanja ima tri načina i ne briše pojedinačno odabrana trajanja. Prije prihvaćanja provjeriti kontrast svih kombinacija. U brzim postavkama prikazati preporuku i trenutačnu vrijednost, a ostale izbore otvoriti u retku.

## Redoslijed rada

1. Popisati postojeće prijelaze i objediniti trajanja. Odaziv počinje odmah. Prekinuti prijelaz pri brzom ponovnom odabiru. Smanjeno kretanje sustava ima prednost.
2. Uskladiti tekstualne radnje, retke i kartice (G01, G21). Tekst mijenja samo boju. Aktivni rok zadržava podlogu bez lijeve crte. Neaktivne kontrole ne reagiraju. Tražilica i zaglavlje miruju.
3. Provjeriti dodir i tipkovnicu (G31, G46). Mete najmanje 44 × 44 px, vidljiv fokus, bez dvostrukog pokretanja. Status mora biti razumljiv i bez animacije.
4. Uskladiti sklopive odjeljke, prekidače i prijelaze (G19). Trokut prati otvorenost. Fokus i aktivna kontrola ostaju vidljivi. Konstrukcija dijaloga pripada fazi 2.3.
5. Ugraditi pojedinačne preglede u Izgled (G23, G35). Pregled ima prekid i povratak. Samo namjenski pregled izgleda privremeno mijenja prikaz prelaskom miša. Filtri mijenjaju rezultate tek potvrđenim odabirom.
6. Pilotirati na Mojim zadacima, u Filtrima, Obavijestima i Izgledu. Provjeriti teme, sve primjenjive uloge i širine 390, 820 i 1440 px. Proširiti provjeru na katalog ruta i otvorene podekrane.

## Uvjeti prihvaćanja

Svaka radnja radi bez miša. Brzo uzastopno otvaranje i povratak čuvaju fokus, unos i položaj. Nema treperenja ni neželjenog pomaka. Svaka postavka ostavlja ostale izbore netaknutima. Zabilježiti provjereno, blokirano i neprimjenjivo zasebno za svaku rutu. Zeleni CI i pregled prethode prijenosu.
