# Ogledni rad kao standard tekstualnog rada

## Referenca i opseg

Vlasnik je 14. prosinca 2026. zatražio da iskustvo oglednog rada bude standard za svaki rad. Odobrena referenca je `/aplikacija/ogledni-rad` na Ducturinu stagingu. Osnova ove izmjene je `759443ed0230285bd4c00ae8e746d5ba51e8d1c0`, uključujući prethodne popravke fonta i spuštanja tipkovnice na iOS-u.

Promjena obuhvaća studentske tekstualne radove prije početka, tijekom pisanja i nakon predaje. Zajednički su okvir, papir, tipografija, prilagodba širini, raspored panela, načini prikaza i postavke čitanja. Aktivni rad zadržava postojeći editor i njegove funkcije. Slajdovi i tablice zadržavaju svoje editore.

Ogledni rad ostaje javni primjer s izmišljenim sadržajem. Stvarni rad koristi postojeće klijente i podatke ustanove. Podaci na ovim snimkama i u pregledničkim provjerama izmišljene su ugovorne testne vrijednosti.

## Ponašanje koje mora ostati očuvano

| Stanje | Zajedničko iskustvo | Pravilo podataka |
| --- | --- | --- |
| Novi rad | Isti papir, naslov, paneli, postavke i mobilna navigacija; postojeći predložak i gumb za početak | Dokument i evidencija ne otvaraju se prije izričitog početka i potvrde poslužitelja |
| Pisanje | Isti okvir kao ogledni rad; stvarni alati, izvori, mentor i provjere | Postojeći editor, spremanje i obnova lokalnog rada ostaju na svojim dosadašnjim putovima |
| Predani rad | Isti okvir, sadržaj poglavlja, postavke papira i broj riječi; vidljiva potvrda | Čita se samo `documentId` i `revision` iz potvrde; nema otvaranja evidencije ni uređivanja predanog teksta |

Skriveni panel ne otkriva se sam pri običnom prelasku između načina rada. Izričito otvaranje alata može ga privremeno pokazati i pritom zadržava neposlani nacrt kroz zatvaranje i promjenu kartice. Korisnikov izbor vidljivih skupina ostaje sačuvan.

## Snimke zaslona

Snimke prikazuju cijelu površinu aplikacije pri DPR-u 1, uz hrvatske poruke. Papir ima vlastito pomicanje; snimka ne razvlači dokument izvan stvarnog prikaza aplikacije. U svakom paru postavke teme i papira jednake su. Različiti naslovi i sadržaj dokumenta namjerni su.

| Prikaz | Referenca glavne grane | Ogledni rad nakon izdvajanja zajedničkog stila | Novi rad | Pisanje | Predani rad |
| --- | --- | --- | --- | --- | --- |
| Tamno, 1440 px | [Referenca](baseline-1440-dark.png) | [Ogledni](sample-1440-dark.png) | [Novi](new-1440-dark.png) | [Pisanje](started-1440-dark.png) | [Predani](submitted-1440-dark.png) |
| Svijetlo, 1440 px | [Referenca](baseline-1440-light.png) | [Ogledni](sample-1440-light.png) | [Novi](new-1440-light.png) | [Pisanje](started-1440-light.png) | [Predani](submitted-1440-light.png) |
| Tamno, 400 px | [Referenca](baseline-400-dark.png) | [Ogledni](sample-400-dark.png) | [Novi](new-400-dark.png) | [Pisanje](started-400-dark.png) | [Predani](submitted-400-dark.png) |
| Svijetlo, 400 px | [Referenca](baseline-400-light.png) | [Ogledni](sample-400-light.png) | [Novi](new-400-light.png) | [Pisanje](started-400-light.png) | [Predani](submitted-400-light.png) |

## Usporedba i namjerne razlike

| Regija ili radnja | Očekivanje i provjera |
| --- | --- |
| Papir i naslov | Iste izmjerene širine, položaj, odmaci, zaobljenje, boje i tipografija; različit naslov smije zauzeti različit broj redaka |
| Zaglavlje i alati | Jednake visine; alati ostaju u jednom retku na 1440, 1050, 400 i 390 px |
| Tablet | Na 1050 px lijevi se panel sklanja, desni ostaje uz tekst; spremljeni raspored C ne sužava ga u traku ikona |
| Mobitel | Nema vodoravnog prelijevanja; donja navigacija i sadržaj rade; predani rad nudi „Čitaj” |
| Prije početka | Uređivanje je isključeno, vidljivi su stvarni predložak i upute; nema izmišljenih komentara i statistike iz oglednog rada |
| Nakon početka | Postavke teme preživljavaju početak, poziva se postojeći početak rada i otvara se stvarni editor |
| Nakon predaje | Vidljiva je potvrda, tekst je zaključan; broj riječi dolazi iz predane verzije, dostupan i u sadržaju na mobitelu |
| Postavke | Promjena papira dostupna je kroz „Više” i „Prikaz i čitanje”; povijest i prečaci bez odgovarajućeg dokumenta nisu ponuđeni |

## Provjera i ponavljanje

Produkcijska izgradnja i TypeScript provjereni su s izmišljenim poslužiteljem na lokalnoj adresi. `tekst:lint`, `crta:lint` i `git diff --check` prolaze. Ciljani komponentni testovi pokrivaju montažu novog rada, obavijest prije početka, predaju, postavke, navigaciju i očuvanje nacrta. Pregledničke provjere pokrivaju:

- `e2e/work-experience.spec.ts`: novi, započeti i predani rad naspram oglednog rada, dvije teme, četiri širine; snimke i mjerenja; početak tek na klik; točna predana verzija i odsutnost zapisivanja u zaključanom radu.
- `e2e/editor-prototip-izgled.spec.ts` i postojeće provjere oglednog rada: izgled i načini rada, alati na računalu i mobitelu, postojeći popravak tipkovnice.
- Neovisni funkcionalni prolaz: početak, ponovni pokušaj, dvostruki klik, obavijest, spremanje, mrežni prekid, istek prijave, prekid obnove, dvije kartice i tok predaje.

Standardna ponovljiva naredba nakon izgradnje aplikacije, iz `packages/app`:

```sh
E2E_SKIP_BUILD=1 pnpm exec playwright test e2e/work-experience.spec.ts --workers=1
```

Lokalno je korišten Chromium 158, kroz privremenu konfiguraciju s eksplicitnom putanjom preglednika, jer preuzimanje verzije Playwrighta nije bilo dostupno. Izmijenjena aplikacija provjerena je na produkcijskoj izgradnji `VIYdYTjzGlOiAwmJvWhlI`; četiri završna testa usporedbe prolaze. Poslužitelj i preglednik pokretani su zajedno. Odvojene referentne snimke neizmijenjene glavne grane snimljene su kroz `next dev` u zasebnoj radnoj kopiji. CI koristi konfiguraciju i preglednike repozitorija.

## Granice dokaza

Ovo su lokalne provjere sa sintetičkim odgovorima ustanove. Nisu dokaz prijavljenog rada na udaljenom stagingu, stvarnog fizičkog iPhonea ni objave na staging adresi. Neovisni pregled i QA vežu završne rezultate uz puni SHA u PR-u. Stanje GitHub CI-ja i isporuke navodi se zasebno u PR-u.
