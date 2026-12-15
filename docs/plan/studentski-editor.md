# Studentski editor · stanje i sljedeći korak

Ažurirano 15. prosinca 2026. Cilj je da student može pisati svaki novi i započeti rad istim alatima kao u oglednom radu. Ogledni rad služi za usporedbu. Predani rad zadržava ograničenja čitanja.

## Pisanje nakon rotacije

U započetom radu na dodirnom zaslonu od 390 × 844 upiši rečenicu i označi je. Okreni zaslon na 844 × 390. Prije popravka nestajao je gumb „Spusti tipkovnicu” jer se iznad 760 px uklanja donja traka. U ovoj izmjeni gumb prelazi u gornju traku dok je tekst u fokusu, pri širini 761–920 px i visini do 540 px.

- [Automatska provjera](../../packages/app/e2e/quick-tools.spec.ts) u Chromiumu s izmišljenim podacima pokriva širine 761, 844 i 920 px pri visini 390 px. Ostaje jedan gumb veličine barem 44 × 44 px i odabir se čuva. Dodir uklanja fokus bez gubitka teksta. Povratak u uspravni položaj vraća pet navigacijskih gumba.
- Pri 844 × 390 bez dodirnog zaslona gumb je skriven.
- Otvoreno je ponašanje stvarne zaslonske tipkovnice na iPhoneu i Androidu. Simulacija provjerava fokus i raspored. Trajni test koristi započeti rad. Isti postupak prošao je i u dodatnoj lokalnoj provjeri odmah nakon klika na „Započni rad” uz podatke iz testa [izgleda rada](../../packages/app/e2e/work-experience.spec.ts).

## Što već ima provjere

| Područje | Raniji dokaz | Granica provjere |
| --- | --- | --- |
| Izgled rukopisa | [Usporedbe u dvije teme](https://github.com/ductura/Institution_front_web_chrome/pull/2210) i [tablet](https://github.com/ductura/Institution_front_web_chrome/pull/2224) | Početni prikaz ne pokriva otvorene izbornike ni tipkovnicu. |
| Ogledni rad na mobitelu | [Rotacija i lokalna pohrana](https://github.com/ductura/Institution_front_web_chrome/pull/2253) | Započeti rad koristi zasebnu traku alata. |
| Izvoz nacrta | [TXT i bilješke](https://github.com/ductura/Institution_front_web_chrome/pull/2251) | [Scenariji izvoza](../../packages/app/e2e/export-menu.spec.ts) |
| Odgovori mentoru | [Razmjena poruka](https://github.com/ductura/Institution_front_web_chrome/pull/2254) | [Simulirani poslužitelj](../../packages/app/e2e/teacher-student-sync.spec.ts) |
| Oporavak nacrta | [Gubitak veze, istek prijave i više kartica](../../packages/app/e2e/editor-otpornost.spec.ts) | Potrebna je zasebna potvrda na stvarnom poslužitelju. |

## Sljedeća provjera

Na 320, 360 i 390 px usporediti širinu dodirnih površina prije i nakon označavanja teksta u novom i započetom radu. Provjeriti da se „Mentor”, „Pitanje mentoru” i „Spusti tipkovnicu” mogu zasebno dodirnuti bez pomicanja trake. Uz rezultat zabilježiti stanje rada, veličinu zaslona, test i poveznicu na izmjenu.
