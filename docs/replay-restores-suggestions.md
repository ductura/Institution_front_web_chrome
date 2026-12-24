# Reprodukcija vraćanja, prijedloga i tri teme

## Ugovor i opseg

Izvor je vlasnikov zahtjev u razgovoru 14. prosinca 2026.: dovršiti reprodukciju `restores` i `suggestions` za studenta i nastavnika, zadržati provjere integriteta i pripremiti tri odabrana izgleda. Vlasnik je naknadno izričito odobrio spajanje; redoviti obvezni gateovi i dalje određuju smije li se provjereni commit spojiti.

Rad se nastavlja na `df051b67ee997a03059d5ffd0d2e4c5b04eb9fb0` ([PR #2183](https://github.com/ductura/Institution_front_web_chrome/pull/2183)). Ranija lokalna grana nije dovršila prijenos prije prekida i nije pronađena u obnovljenom radnom prostoru ni među GitHub objektima. Zato se ne primjenjuje stari diff preko novog reproduktora. Novi main već uklanja prvotnu bezuvjetnu zabranu oznaka i ima zajednički N09, studentske nacrte, ciljanu navigaciju i provjeru predane verzije. Ti se ulazi zadržavaju.

**Invarijanta:** prikazuje se samo cijeli provjeren zapis. Oznake su dodatni opis događaja; ne mijenjaju kanonske bajtove, izvor događaja, hashove, redoslijed, dokumente ili prekide. Neispravan zapis nema djelomični reproduktor.

**Mjesta:** `src/client/replay-marks.ts`, `src/client/replay.ts`, `src/client/replay-record`, semantički opisi u `src/components/replay` i postojeći zajednički N09 pod `packages/app/src/host/teacher/n09`. Nema promjena poslužiteljskih postavki, baze ili ovlasti.

**Stvarni pozivatelji:** studentska i nastavnikova ruta reprodukcije, uključujući postojeće ulaze iz rada, Studija, povijesti, sažetka i predane verzije. `loadSubmittedReplay` ostaje vezan uz potvrdu predaje, identitet rada i točan head zapisa.

Pregled svih montiranih ruta potvrdio je tri omotača zajedničkog N09: `StudentReplay`, nastavnički `ReplayPage` i `teacher/submissions/SubmittedReplay`. Sva tri sada prosljeđuju isti prag velikog lijepljenja. Stari izravni prikaz `ReplayView` ima pozivatelje samo u testovima; zadnja stranica bila je u obrisanoj mapi `src/_cekanje/app` (ARH-G5).

**Poznate granice:** lokalni testovi s ugovornim oglednim odgovorima nisu dokaz prolaza cijelog produkcijskog stoga. Priprema grane nije kanonski review ili QA PASS za spajanje. Rezultati iz izgubljenog ranijeg checkouta ne prenose se na ovaj kod.

## Semantika prema poslužitelju

Pregledani su [serverski PR #1655](https://github.com/ductura/Institution_server/pull/1655) i [nastavnički PR #2177](https://github.com/ductura/Institution_front_web_chrome/pull/2177). Aktualni serverski izvor usporedbe je `fe792147d9d5743f21549d9dec7d4dcac8ad251f`.

- [Vraćanje](https://github.com/ductura/Institution_server/blob/fe792147d9d5743f21549d9dec7d4dcac8ad251f/docs/contracts/replay-restores-v1.md) opisuje samo zadnji događaj označenog segmenta, čiji je izvor `unattributed`. Raniji unos u tom segmentu ne postaje vraćanje.
- [Prihvaćeni prijedlog](https://github.com/ductura/Institution_server/blob/fe792147d9d5743f21549d9dec7d4dcac8ad251f/docs/contracts/suggestion-writing-log-v1.md) vezan je uz cijeli segment koji točno odgovara primjeni prijedloga. Svi njegovi koraci zadržavaju to značenje.
- Poslužitelj čita mape vraćanja, prijedloga i razrješenja neovisno. Dopušteno preklapanje zadržava sve opise, uz dosljedne brojeve revizija; izvor `applied-suggestion` time ne postaje dopušten.
- Zadržavaju se provjere zatvorenog oblika, pripadnosti hasha stranici i zapisu, potpunog lanca, uklonjenog raspona i dokumenta nakon koraka. Odgovor 409 odbacuje cijelo prethodno čitanje sa svim oznakama.
- Prikaz „Prije” nakon prekida mora koristiti provjereni početni dokument tog koraka. Prethodni indeks s druge strane prekida nije njegova zamjena.

## Tri izgleda i obje uloge

Vlasnik je odabrao sva tri izgleda: **Grafit i zlato**, **Studio I** i **Studio II**. Dodaju se kao palete postojećeg zajedničkog reproduktora, u postavkama „Aa”, uz zadržavanje izbora okvira, papira, veličine teksta i svih postojećih kontrola. Pamti se samo postavka prikaza na uređaju.

Za istu obradu velikih lijepljenja obje uloge čitaju isti postojeći sažetak i prag ustanove. To je dopušteno vlasniku rada; poslužitelj zapisuje samo nastavnikov pristup. Dokaz su [implementacija](https://github.com/ductura/Institution_server/blob/fe792147d9d5743f21549d9dec7d4dcac8ad251f/db/main/migrations/20261021130000_audit_access_log_write.sql) i [postojeći pgTAP test](https://github.com/ductura/Institution_server/blob/fe792147d9d5743f21549d9dec7d4dcac8ad251f/db/main/tests/081-audit-access-log-write.sql). Prikaz reprodukcije ne čeka odgovor sažetka; odgovor druge sesije ili drugog rada ne smije se primijeniti.

Izvorni prilozi su `Ductura_Reprodukcija.html`, `Ductura_Studio_Claude_Code.zip` i `Ductura_Studio_II_Claude_Code.zip`. Usporedba uloga i usporedba s prototipom odvojeni su dokazi. Jednaki pikseli između uloga sami po sebi ne dokazuju jednakost s izvornim prototipom.

Palete koriste boje iz tih priloga u zajedničkom rasporedu N09. To nisu tri zasebna playera. Svijetli okvir i tamni papir ostaju neovisne postavke; lokalni tokeni napomena prate okvir, a oznake u rukopisu prate papir. Pristupačni nazivi promjena i sesija uključuju njihov vidljivi tekst.

## Regresijski kriteriji

1. Obične povijesti ostaju čitljive; prihvaćeni prijedlog pokriva sve događaje svog segmenta, vraćanje samo završni.
2. Preklapanje oznaka i razrješenja čita se i prikazuje bez gubitka značenja. Nedosljedne revizije i tuđe oznake odbijaju se.
3. Ista pravila vrijede za HTTP čitač i izravni graditelj; 409, odjava, praznine i neispravan kanonski sadržaj ne prikazuju djelomični rad.
4. Obje uloge koriste iste teme, kontrole i prag velikog lijepljenja; postavke ne spremaju sadržaj rada.
5. Zadržavaju se studentski nacrti, potvrđena predaja, ciljani odlomak i povratak na izvorni alat.
6. Uski telefon, vodoravni telefon, tipkovnica i dijalozi zadržavaju dostupne kontrole i jasan fokus.

**Što bi promjenu moglo oboriti na QA-i?** Označavanje običnog unosa kao vraćanja; gubitak dijela prihvaćenog prijedloga ili preklapanja; prikaz pogrešnog dokumenta „Prije”; gubitak zaštite predane verzije; različito značenje iste promjene između uloga; tekst koji ostaje nakon odjave; neobrazložena razlika prema referenci.

## Provjere čitanja i prikaza reprodukcije

Izvršeno na ovoj grani, s oglednim ugovornim odgovorima i stvarnim graditeljima kanonskih zapisa:

| Provjera | Rezultat |
| --- | --- |
| Čitač, timeline, player, nove oznake i postojeće provjere predane verzije | 140 testova, 5 datoteka, prolaz |
| Zajednički N09 | Osnovni paket 205 testova; dodatne regresije oznaka, podrijetla, naziva, fokusa i vodoravnog telefona prolaze u ciljanim ponavljanjima |
| Stari ReplayView i zajednički opisi oznaka | 56 testova, 4 datoteke, prolaz |
| Otvorena nastavnikova predaja | 8 novih testova, prolaz; 5 testova hooka također prolazi, ali je već uračunato u N09 |
| Oba klijentska TypeScript projekta | Prolaz bez dijagnostika |
| Cijeli aplikacijski TypeScript projekt | Prolaz bez dijagnostika |
| Puni `next build` | Prolaz, uključujući TypeScript i prerenderiranje |
| Pregledničke regresije | 34/34, bez ponavljanja neuspjelih testova u završnom izvođenju: 22 nova i 12 postojećih |
| Pristupačnost | 22/22 axe skeniranja, bez nalaza; WCAG 2.0/2.1/2.2 A i AA, pravila nisu isključena |
| Cijeli player između uloga | 6/6 usporedbi: tri teme na računalu i telefonu, bez maskiranja |
| Rječnik sučelja | 647/647 testova, 4 datoteke |

Završni build ID je `pfIdKlbtWzUr3l3wbIZZQ`. Hashovi svih promijenjenih izvora i testova provjereni su prije i poslije izgradnje te nakon pregledničkih testova; datoteke su ostale iste. Pregledničko izvođenje trajalo je 1,5 minuta. Izlazni kod izgradnje i testova je 0.

| Paleta i dimenzije | Različiti RGB pikseli | Najveća razlika kanala |
| --- | ---: | ---: |
| Grafit, 1440 × 900 | 9 | 2/255 |
| Studio I, 1440 × 900 | 70 | 4/255 |
| Studio II, 1440 × 900 | 0 | 0 |
| Grafit, 400 × 844 | 2 | 5/255 |
| Studio I, 400 × 844 | 0 | 0 |
| Studio II, 400 × 844 | 0 | 0 |

Sve slike imaju identične dimenzije i alpha kanal između uloga. Nepodudaranja su na rubovima zaobljenih kontrola; njihov položaj i mala amplituda odgovaraju razlikama rasterizacije, što je zaključak iz mjerenja, ne tvrdnja o unutarnjoj implementaciji preglednika. Provjereni su i 320 × 568 te 844 × 390, otvorena/zatvorena mobilna ladica, povrat fokusa i dovoljne dodirne površine.

Prije popravka četiri nova klijentska testa dokazala su gubitak oznake na ranijem koraku prijedloga, odbijanje valjanog preklapanja, prihvaćanje neispravnog razrješenja kroz izravni graditelj i nedostatak stvarnog dokumenta „Prije” nakon nastavka. Zadržani su negativni testovi kanonskih bajtova, hasha uklonjenog raspona, dokumenta nakon koraka, rezerviranog izvora i potvrde predaje.

Puna aplikacijska provjera i izgradnja koristile su `NODE_OPTIONS='--max-old-space-size=3584 --max-semi-space-size=4'`. Raniji pokušaji s manjim heapom iscrpili su memoriju; završne provjere ne isključuju provjeru tipova. Pregledničke provjere koriste Chromium 158.0.8127.0 i posluživanje produkcijske izgradnje kroz `next start`. Lokalni harness mijenja samo putanju preglednika i port; koristi postojeće stroge API fixturee i iste axe kriterije, bez preskakanja pravila.

Vizualna usporedba obuhvaća cijeli N09 bez maski na 1440 × 900 i 400 × 844. Dekodirane slike moraju imati iste dimenzije i alpha kanal. Dopušteno je najviše 0,01 % različitih RGB piksela, svaki s razlikom do 6/255, zbog iscrtavanja zaobljenih rubova. Prva mjerenja pokazala su 9 piksela u grafitnom desktop prikazu, 2 na telefonu i 70 na rubovima dvaju kružnih markera u Studiju I, bez promjene geometrije ili teksta. Izvještaj bilježi stvarni broj, najveću razliku i granice. To nije tvrdnja o doslovnoj jednakosti svih piksela ili svih izvornih prototipova.

Za ponavljanje u standardnom okruženju repozitorija:

```sh
# src/client
pnpm exec vitest run replay-record/replay-annotations.test.ts replay.test.ts replay-record/replay-timeline.test.ts replay-record/replay-player.test.ts replay-record/submitted-replay.test.ts
pnpm exec tsc --noEmit
pnpm exec tsc --noEmit -p tsconfig.ductus.json

# packages/app
pnpm exec vitest run src/host/teacher/n09 src/host/teacher/submissions/SubmittedReplay.dom.test.ts
NODE_OPTIONS='--max-old-space-size=3584 --max-semi-space-size=4' pnpm exec tsc --noEmit
NEXT_TELEMETRY_DISABLED=1 INSTITUTION_SERVER_URL=http://127.0.0.1:9 OIDC_ISSUER=https://izdavatelj.invalid/putanja NODE_OPTIONS='--max-old-space-size=3584 --max-semi-space-size=4' pnpm run build
E2E_SKIP_BUILD=1 pnpm exec playwright test e2e/replay-annotations.spec.ts e2e/replay-roles.spec.ts e2e/student-other.spec.ts
```

## Granice potvrđenog rezultata

- Gornja mjerenja odnose se na čitanje i prikaz postojećih valjanih oznaka. Naknadni nastavak povezuje stvarno vraćanje i prihvaćanje s točno potvrđenim revizijama; njegov ugovor, trajni red oznaka i zasebne regresije opisani su u [Zapisivanju vraćanja i prihvaćenih prijedloga](replay-producers.md). Verzija dokumenta i dokaznog segmenta razlikuju se: obična izmjena dokumenta v4 legitimno se zapisuje kao segment v2.
- Nastavnikova otvorena predaja zadržava provjeru potvrde, digesta, dokumenta, revizije i točnog heada kroz `loadSubmittedReplay`. Studentski ulaz zadržava postojeći gate potvrde i poslužiteljski odsječak predaje; ovdje mu nije dodana zasebna Ed25519 provjera potvrde.
- Testovi telefona koriste dimenzije preglednika; nisu izvođenje na fizičkom iPhoneu ili Androidu. Ovdje nije proveden cijeli produkcijski stog s pravom predajom.
- Tijekom početne pripreme `main` je napredovao na `b309df6ada5494808fbfe96364f8d672ee45d538` ([PR #2185](https://github.com/ductura/Institution_front_web_chrome/pull/2185)); tadašnja usporedba pokazala je samo opt-in BrowserStack workflow, dokumentaciju, CI skripte i njihove testove. Reprodukcijski kod nije promijenjen. Početna priprema koristila je bazu `df051b67`; konačni [PR #2187](https://github.com/ductura/Institution_front_web_chrome/pull/2187) spojen je kao `33841a2f2c05d604518ef9e3bd994d80f2964422`. Nastavak zapisivanja i njegova završna izgradnja te 34/34 pregledničke regresije dokumentirani su u [Zapisivanju vraćanja i prihvaćenih prijedloga](replay-producers.md).
- Neovisni pregled pomoćnog agenta otklonio je razlike trećeg ulaza, kaskade boja i podrijetla nakon praznine. To je savjetodavni pregled, ne kanonski review ili QA PASS. Vlasnik je 14. prosinca 2026. izričito odobrio spajanje; redoviti obvezni gateovi i dalje određuju smije li se provjereni commit spojiti.

`pnpm orch:overlap` i `pnpm orch:preflight` ne postoje u ovom repozitoriju.
