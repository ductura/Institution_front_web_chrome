# R-101 · Zadnja promjena odabranog dana

Dvije ogledne sesije počinju 31. prosinca u 22.30 i 23.30 po UTC-u. U Zagrebu prva pripada 31. prosinca 2026., a druga 1. siječnja 2027. U prvom danu zadnji redak okuplja promjene 4 do 6.

- Odabir retka kao i prije otvara promjenu 4 s tekstom „Lišće”.
- Zasebna tipka ispod datuma otvara cijeli rad na promjeni 6. Vidi se „Lišće se razgradilo.” Sljedećeg dana dodan je Uvod, koji na promjeni 6 još ne postoji.
- U drugom danu zadnji redak vodi na promjenu 10. Nova tipka otvara promjenu 12 s dovršenim tekstom obaju poglavlja.

Datum ostaje datum početka sesije u Zagrebu. Tipka otvara zadnju zabilježenu promjenu u toj skupini. Iz zapisa se ne može zaključiti kako je rad izgledao točno u ponoć, osobito kad sesija prelazi u drugi dan ili postoji prekid.

## Snimke i mjerenja

Chromium u ljusci aplikacije s izmišljenim radom, u dvostrukoj gustoći piksela. Snimljen je otvoren prvi dan. Na telefonu se prikaz otvara dodirom, na računalu klikom ili tipkom Enter. Brojevi u stupcima za slova označavaju veličinu i debljinu. Visina je u CSS pikselima.

| Širina i tema | Uloga | Redak prije i poslije | Tipka dana | Boja teksta tipke dana | Visina tipke dana | Snimke |
|---|---|---|---|---|---:|---|
| 360, svijetla | student | 13.5px / 700 | 13.5px / 400 | rgb(36, 36, 34) | 44.00 | [prije](prije-360-light.png) i [poslije](poslije-360-light.png) |
| 360, tamna | nastavnik | 13.5px / 700 | 13.5px / 400 | rgb(244, 242, 236) | 44.00 | [prije](prije-360-dark.png) i [poslije](poslije-360-dark.png) |
| 390, svijetla | student | 13.5px / 700 | 13.5px / 400 | rgb(36, 36, 34) | 44.00 | [prije](prije-390-light.png) i [poslije](poslije-390-light.png) |
| 390, tamna | nastavnik | 13.5px / 700 | 13.5px / 400 | rgb(244, 242, 236) | 44.00 | [prije](prije-390-dark.png) i [poslije](poslije-390-dark.png) |
| 400, svijetla | student | 13.5px / 700 | 13.5px / 400 | rgb(36, 36, 34) | 44.00 | [prije](prije-400-light.png) i [poslije](poslije-400-light.png) |
| 400, tamna | nastavnik | 13.5px / 700 | 13.5px / 400 | rgb(244, 242, 236) | 44.00 | [prije](prije-400-dark.png) i [poslije](poslije-400-dark.png) |
| 1050, svijetla | student | 13.5px / 700 | 13.5px / 400 | rgb(36, 36, 34) | 44.00 | [prije](prije-1050-light.png) i [poslije](poslije-1050-light.png) |
| 1050, tamna | nastavnik | 13.5px / 700 | 13.5px / 400 | rgb(244, 242, 236) | 44.00 | [prije](prije-1050-dark.png) i [poslije](poslije-1050-dark.png) |
| 1250, svijetla | student | 13.5px / 700 | 13.5px / 400 | rgb(36, 36, 34) | 44.00 | [prije](prije-1250-light.png) i [poslije](poslije-1250-light.png) |
| 1250, tamna | nastavnik | 13.5px / 700 | 13.5px / 400 | rgb(244, 242, 236) | 44.00 | [prije](prije-1250-dark.png) i [poslije](poslije-1250-dark.png) |
| 1440, svijetla | student | 13.5px / 700 | 13.5px / 400 | rgb(36, 36, 34) | 44.00 | [prije](prije-1440-light.png) i [poslije](poslije-1440-light.png) |
| 1440, tamna | nastavnik | 13.5px / 700 | 13.5px / 400 | rgb(244, 242, 236) | 44.00 | [prije](prije-1440-dark.png) i [poslije](poslije-1440-dark.png) |

Uzorak je postojeća podcrtana tipka za otvaranje raspona u tablici. Obje tipke koriste `.jump` iz `Story.module.css`, najmanju visinu 44 CSS piksela, prozirnu pozadinu i boju okolnog teksta. U obje teme izmjerena je ista boja teksta za oba skoka. Obje tipke nasljeđuju Ductura UI. Broj je podebljan u zaglavlju retka, a tipka dana izvan zaglavlja zadržava običnu debljinu. Izmjereni stilovi broja retka isti su u svakom paru snimki. Vodoravnog prelijevanja stranice nema.

Uspoređene su zajedničke izgradnje val72 i val73 na osnovi `0390647d`. Obje imaju istu dopunu za kretanje tipkom Tab nakon zatvaranja priče. Jedina razlika u komponenti `Story` odnosi se na otvaranje zadnje promjene dana. Datum se može otvoriti u tablici i pri čitanju teksta. Tipka se ne prikazuje u odabiru za ispis, na papiru ni u skupini bez datuma.
