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

## Donja traka pri označavanju teksta

[PR #2263](https://github.com/ductura/Institution_front_web_chrome/pull/2263) pokriva i uspravni položaj. Kad se pojavi deveti alat, izbornik stila odlomka zahvaćao je dio gumba za navod. Sada je ograničen na vlastitu površinu. Traka koristi slobodni prostor između alata za veće dodirne površine.

| Širina zaslona | „Spusti tipkovnicu” prije | Nakon izmjene | Širina preostalih alata |
| --- | --- | --- | --- |
| 320 px | 32,9 px | 44 px | 34,5 px |
| 360 px | 37,3 px | 44 px | 39,5 px |
| 390 px | 40,7 px | 44 px | 43,3 px |

Mjerenja u tablici odnose se na označeni tekst. Visina je 44 px. U Chromiumu svih šest parova snimaka donje trake neposredno nakon pokretanja novog rada i u započetom radu jednako je do piksela (tri širine, sa i bez odabira). Usporedba obuhvaća samo traku. Trajni test u quick-tools provjerava da se površine ne preklapaju i da svi alati stanu u jedan red.

## Povratak pisanju nakon navoda

[Provjera na iPhoneu 15](https://github.com/ductura/Institution_front_web_chrome/actions/runs/49581821792) potvrdila je tipkovnicu, promjenu stila i umetnuti navod u izoliranom editoru v4. Provjera povratka pisanju nije prošla. Fokus je ostao u editoru. Zapisnik nije razlikovao položaj gumba, dodirnu površinu i očuvanje probnog teksta.

U lokalnoj simulaciji prikaza 390 × 844 px vidljivi je dio nakon otvaranja tipkovnice bio između 60 i 536 px. Prije promjene gumb je završavao na 841 px. Nakon prilagodbe završava na 533 px. Dodatna obavijest iznad teksta naknadno je pomaknula navod, pa editor pri promjeni visine lista ponovno provjerava položaj kursora.

- [Položaj trake, zumiranje i rotacija](../../packages/app/e2e/quick-tools.spec.ts)
- [Vidljivost navoda pri naknadnoj promjeni sadržaja](../../packages/app/e2e/quick-source-lookup.spec.ts)
- [Provjera na fizičkom uređaju](../BROWSERSTACK.md)

## Uvećanje prikaza nakon odabira izvora

[Nakon spajanja #2269](https://github.com/ductura/Institution_front_web_chrome/actions/runs/49604546107) na iPhoneu 15 prošli su unos, promjena stila, odabir izvora i umetanje navoda. Fokus i navod ostali su u editoru. Pri povratku pisanju Safari je prijavio mjerilo 1,1043 i vidljivu visinu 394,5 px uz pomak 62,28 px. Gumb je zauzimao raspon od 468 do 512 px i cijeli je ostao ispod vidljivog prostora. Test je stao prije rotacije.

U izoliranoj lokalnoj provjeri pretraga je imala tekst od 14,5 px, a polja za stranicu i posredni izvor 13,5 px. Obrazac sada na dodirnim zaslonima koristi najmanje 16 px. Ručno zumiranje i provjera položaja gumba ostaju nepromijenjeni.

## Pomak tipkovnice nakon rotacije

[Na iPhoneu 15 nakon #2278](https://github.com/ductura/Institution_front_web_chrome/actions/runs/49608229435) prošli su unos, promjena stila, umetanje navoda i povratak pisanju. U vodoravnom prikazu mjerilo je bilo 1. Test je prijavio gumb od 92 do 136 px i vidljivi prostor od 133 do 301 px. Navod i fokus ostali su sačuvani.

U lokalnoj simulaciji problem se ponavlja ako se vrh vidljivog prostora pomakne s 92 na 133 px bez dodatne obavijesti preglednika. Editor zato još jednom očita položaj nakon rotacije ili promjene veličine. [Test](../../packages/app/e2e/quick-tools.spec.ts) provjerava cijeli gumb, dodir središta, položaj kursora i očuvanje teksta.

## Visina prozora i položaj dokumenta u Safariju

[Na iPhoneu nakon #2281](https://github.com/ductura/Institution_front_web_chrome/actions/runs/49612630367) unutarnja visina prozora bila je 210 px, vidljiva visina 168 px, a pomak 133 px. Razlika visina od 42 px sama ne doseže prag od 80 px. Editor zato uzima u obzir i zaklonjeni gornji dio prikaza, uz zadržanu zaštitu ručnog zumiranja.

U istom je mjerenju vrh dokumenta bio na −183 px, a vidljivi je dio stranice počinjao na 183 px unutar dokumenta. U koordinatama gumba to daje početak na 0 px. Iz starog rezultata nije moguće potvrditi da je gumb bio zaklonjen na fizičkom uređaju. Test sada računa granice u istim koordinatama kao i gumb te i dalje zahtijeva cijelu površinu od najmanje 44 × 44 px, pogodak u sredini, stvarno zatvaranje tipkovnice i očuvanje navoda.

## Sljedeća provjera

[Provjera nakon #2283](https://github.com/ductura/Institution_front_web_chrome/actions/runs/49616138064) prošla je u oba smjera na iPhoneu 15. Potvrđeno je zatvaranje tipkovnice i očuvanje teksta i navoda u izoliranom editoru. Slijedi fizička provjera na Samsungu putem opcije `samsung-editor`.
