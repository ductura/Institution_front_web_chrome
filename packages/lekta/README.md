# @ductura/lekta

Lekta u Ducturi: Lektin kod (parser, analiza, provjere, alati, citati, naslovnice, povijest, popravak)
preuzet **doslovno** s pribijenog Lektina commita (`LEKTA-PIN.json`). Iste funkcije, isti rezultati,
ista brzina: ništa se ne izbacuje radi provjera. Jedine izmjene su adapteri u `PRILAGODBE.patch`
(vidi niže); datoteke se ne uređuju ručno mimo skripte. Lekta se samo čita.

## Sinkronizacija

```
node scripts/lekta-sinkron.mjs --lekta <putanja-do-Lekte>                 # ispis razlika prema pinu
node scripts/lekta-sinkron.mjs --lekta <putanja> --sha <commit>           # razlike prema drugom commitu
node scripts/lekta-sinkron.mjs --lekta <putanja> [--sha <commit>] --primijeni   # prepiši i ponovno pribij
```

Skripta uzme doslovni pin, na njega primijeni `PRILAGODBE.patch` i tek onda ispisuje dodano, promijenjeno
i uklonjeno, popis neriješenih uvoza (granica paketa) i testove koji ostaju izvan paketa. `--primijeni`
zapisuje i manifest u `LEKTA-PIN.json`: SHA-256 svake Lektine datoteke s pina (`izvor`) i popis datoteka
koje zakrpa ili zamjena mijenja (`prilagodbe`); `ductura/pin.test.ts` drži paket uz taj manifest. Nakon izmjene
adaptera: `--zapisi-prilagodbe` ponovno zapiše zakrpu; `--pristine <dir>` zapiše doslovni pin bez prilagodbi.

## Prilagodbe: Lektini ulazi, zamjene i mala zakrpa

Od Lekte v2.2.18 (DAN-1657) mreža, analitika, pravopis i vrste rada idu kroz Lektine javne ulaze, bez zakrpe nad
njezinim izvorom. Ductura ih postavlja u `ductura/adapteri.ts`, koji već pri uvozu sve zatvara:

| Lektin ulaz | U Lekti | U Ducturi |
| --- | --- | --- |
| `config/network.ts` `setNetworkTransport`: `crossref-existence`, `crossref-enrichment` | Crossref izravno | Ductura API: `citations.verify-existence.get`, `citations.enrich.get` (`postaviDucturaAdaptere({ poziv })`) |
| `setNetworkTransport`: `domestic-corpus`, `tool-analytics` | domaći korpus, POST na Lektinu analitiku uz privolu | `'disabled'`: nema rute, analitika isključena i bez pitanja o privoli |
| `audits/spellcheck-runner.ts` `setHrCheckerFactory` | `hunspell-asm` i hr-dict kao statični asset | vlastita JS provjera (`dict/pogon.ts`, `dict/spell`, LEKTA-PRAVOPIS-JS) nad istim rječnikom, presude jednake Hunspellovim; bez nje „nije dostupna” |
| `report/work-types.ts` | popis vrsta rada odvojen od cjenika | doslovno; cjenik (`report/pricing.ts`) više nije u paketu |

Ostaju zamjene u cijelosti (`ductura/zamjene/<putanja u paketu>`; skripta ih stavlja preko pina, u `LEKTA-PIN.json`
su među `prilagodbe`):

| Datoteka | U Lekti | U Ducturi |
| --- | --- | --- |
| `config/network.ts` | nepostavljen prijenos znači preglednikov zadani mrežni poziv | isti ulaz, a nepostavljen prijenos je **zatvoren**, pa u paketu nema izravnog mrežnog poziva (uzvodno DAN-1660) |
| `audits/spellcheck-default-loader.ts` | dinamički učitava Lektin Hunspell, rječnik i WASM | samo „Pravopisna provjera nije dostupna.” (DAN-1658) |
| `config/deployment.ts` | URL i javni ključ Lektina backenda | **bez ikakvog URL-a i ključa**; prazno odredište znači „isključeno” |
| `tests/tool-analytics.test.ts` | — | odredište zadano u testu (izmišljeni URL), prijenos koji prosljeđuje na lažni `fetch`; sve Lektine tvrdnje ostaju |

Zamjene nisu u `PRILAGODBE.patch` jer zakrpa nosi i uklonjene retke, a Lektin URL i ključ ne smiju stajati nigdje u
paketu. Zakrpa (oko 3 KB) ima još šest blokova i dva za fast-check 5 u testovima svojstava:

| Lektina datoteka | U Lekti | U Ducturi |
| --- | --- | --- |
| `integration/katedra-capture.ts` | sprema rezultat samo za sesiju iz Katedre | uvijek ishod običnog korisnika (`false`), nema Katedre |
| `analysis/analyze-docx-client.ts` | uz izvedbu zapisuje dijagnostiku u `globalThis` | bez globalnog zapisa; dijagnostika ostaje u `lastUsedAnalysisPath()` i `inlineFallbackTotal()` |
| `analysis/analyze-docx.ts` | sliku za pregled gradi kao base64 URI iz niza | isti URI gradi `FileReader.readAsDataURL` (isti izlaz), pa u kodu nema URL-a koji nosi kod |
| `citations/author-year.ts` | broj glasila na kraju zapisa traži izrazom koji je na dugom nizu znamenki kvadratno spor | isti ishod, linearno trajanje |
| `repair/legal-footnote-repair-fixer.test.ts` | tekst čita brisanjem oznaka | tekst čita iz `w:t`; tvrdnja je ista |
| `repair/link-doi-fixer.test.ts` | tekst čita brisanjem oznaka, a `&` zamjenjuje samo jednom | tekst čita iz `w:t`, zamjenjuje sve; tvrdnje su iste |

Kad prijenos nije postavljen, Lektin kod radi kao Lekta bez mreže (`unchecked`, prazan popis). Dok rute
SRV-CITAT-PROVJERA nisu u izvatku ugovora, testovi koriste lažnu rutu koja vraća Crossref odgovor kao poslužiteljski
proxy. `ductura/mreza-zatvorena.test.ts` čuva da nijedan uvoz paketa iz aplikacije ne dosegne mrežni ulaz ni zadani
pravopis osim kroz `ductura/adapteri.ts`.

Workeri (`analysis/analyze-docx-client.ts`, `source-cross-check-client.ts`) su doslovni: svaki pokreće svoj
modul-worker iz istog builda, a bez Workera Lekta sama pada na glavnu nit s istim izlazom.

## Čuvar `no-direct-api`

Baseline se ne dira. Skenira se sve u `packages/lekta` osim njegove mape `tests/` (jedina preskočena mapa `tests`; u
ostalim paketima se skenira), a uvoz same mape (`../tests`, `./tests`) je „test file import”. Lektine datoteke koje čuvar
prijavljuje imaju usku iznimku u `WAIVED_RULES` (`src/client/no-direct-api.test.ts`), vezanu na SHA-256 točnog
sadržaja i samo za pravila koja se u njima javljaju, s razlogom u komentaru (Daniel 11. 12., PR #1941): dva workera,
čitanje opisnika svojstava u `repair/contract/*`, preuzimanje datoteke u `tools/tool-ui.ts` i tekst koji samo liči na
pravilo (`top`/`parent`, `.action ===`, `location`, riječi u komentarima). Stvarne upotrebe nisu u iznimkama: `global alias` (globalni
zapis dijagnostike) i `code from URL` (`data:` URL slike) uklanja zakrpa, a zadani mrežni poziv zamjena `config/network.ts` (tablice gore). Promjena bilo kojeg bajta takve datoteke
(nova sinkronizacija) ruši iznimku dok je pregled ponovno ne potvrdi.

## Jednakost i brzina

`ductura/jednakost.test.ts` analizira izmišljene radove (tri veličine, dva profila) i uspoređuje izlaz sa
snimkom Lektina izlaza (`ductura/jednakost/lekta-izlaz.json`) i mjerenjem (`ductura/jednakost/mjerenje.json`).
Uživo usporedba i ponovno snimanje iz Lektina koda s pina:

```
node scripts/lekta-sinkron.mjs --lekta <putanja> --pristine packages/lekta/node_modules/.lekta-izvor
cd packages/lekta && LEKTA_IZVOR=node_modules/.lekta-izvor LEKTA_JEDNAKOST_SNIMI=1 npx vitest run ductura/jednakost.test.ts
```

Snimke koje Lektini testovi čitaju (`toMatchFileSnapshot`, samo `tests/fixtures/*-golden.txt|json`) skripta donosi s pina.
Vitest bi ih inače lokalno sam zapisao iz paketa, a u CI-ju pao.

`ductura/pin.test.ts` drži svaku datoteku uz SHA-256 s pina, a `ductura/uvozi.test.ts` učitava svaki modul.
`ductura/adapteri.test.ts` dokazuje isti ishod provjere postojanja i obogaćivanja kroz Ductura API kao Lekta
s izravnim Crossrefom (svi verdikti, povučeni radovi, greške, prekid).

## Što je unutra

`src/docx/parser.ts`, `src/analysis/*`, `src/audits/*` (bez `hr-dict`), `src/tools/*` (bez `*-page.ts`),
`src/citations/*`, `src/title-pages/*`, `src/profiles/compose-profile.ts`, `src/history/*`,
`src/mentor/comment-tasks.ts`, `src/repair/*` (uz `contract/*` i `local-runner/*`), uz Lektine testove, plus
čiste ovisnosti koje te datoteke uvoze (`src/profiles`, `src/scoring`, `src/utils`, `src/config`, `src/session/revision-storage.ts`, `data/*.json`
javni profili i predlošci). Testna potpora (`tests/helpers/*`, `tests/setup/*`) je doslovna; `ductura/setup/`
je Ductura dodatak (poveznica za preuzimanje ne navigira, kao u pregledniku).

## Granica paketa (otvoreno)

Namjerno izvan paketa: komercijalno (cjenik, naplata, referral), Supabase, UI-stranice, integracije, sesija.
Ovi uvozi ostaju neriješeni (ispis skripte):

- `data/sources/source-registry.json`, `data/verification/ledger.json` (tajni/draft podaci) uvozi `verification-registry.ts`,
  a njega `repair/recipe.ts`. U Lekti su oba PRIVATE-IP i ne idu u preglednik; ovdje se ne učitavaju
  (`ductura/uvozi.test.ts`), pa su `repair-contract-adapter` i `repair-contract-request-policy` testovi izvan paketa.
- `src/ui/repair-panel.ts` (samo tipovi) uvozi `ui/repair-items.ts`.
- `audits/hr-dict/hr_HR.aff|dic`: rječnik dolazi kroz WEB-LEKTA-HRDICT (pravopisni pogon).

Testovi za module u paketu ulaze svi osim četrnaest (popis i razlog po testu ispisuje skripta, `OVISE_O_IZVANA`):
`benchmark-fixture` (treba `data/benchmark`), `citation-specs` i tri `repair-contract-*`/`repair-z36-recept-dozvola`
(tajni registar izvora i ledger), `citation-quote-locator`, `repair-anchor-collision`, `repair-element-anchor` i
`repair-package-integrity` (stvarni `.docx` fixtureri) te `evaluate-formatting`, `evaluate-structure` i
`profile-no-mutation` (cijeli `describe.skipIf` bez `.docx` fixturea, pa bi se prazno preskočili). Vraćeni su
`section-insert`, `toc-field`, `measurements-tripwire` i `work-type-estimate`. `.docx` fixtureri nisu preneseni
(pravilo: nikad stvarni studentski radovi).

## Zabranjeni izrazi (PRODUCT §5), otvoreno za odluku vlasnika

Paket je doslovna Lektina logika i nije montiran, a `scripts/forbidden-terms` ne čita `packages/lekta`. U Lektinim
tekstovima ima izraza iz rječnika §5, npr. `tools/tool-ui.ts` („Kopirano ✓”), `analysis/final-document-inspector.ts`
(„skriven”), `citations/verify-badges.ts` („Vjerojatno”), uz „spremljeno”, „Izjava o izvornosti” bez „rada”,
„nedostajućih podataka”, „prepisan” i „rizik”. Sukob „doslovno” i §5 rješava vlasnik/orkestrator prije montiranja
(WEB-LEKTA-DOCX, WEB-LEKTA-ALATI): ili mapa tekstova pri prikazu, ili odluka. Ovdje se tekstovi ne mijenjaju.

## Typecheck (otvoreno)

Paket nema `typecheck` skriptu, pa ga `pnpm -r run typecheck` preskače (Lektin kod ima oko 160 TS grešaka). Ostaje otvoreno.

## Hrvatski rječnik (hr-dict)

`hr-dict/DICTIONARY-LICENSE.txt` u Lekti: „OpenOffice dictionary. Language: Croatian (hr HR). License:
LGPL/SISSL license, 2003. Author: delacko@linux.hr (Denis Lackovic).” Daniel je 11. 12. odobrio iznimku za
hr-dict kao nepromijenjenu datoteku podataka; uvodi se zasebnim zadatkom WEB-LEKTA-HRDICT, ne ovdje. Pogon je
vlastita JS provjera iz `dict/spell` (LEKTA-PRAVOPIS-PREBACI); `hunspell-asm` više nije ovisnost nijednog paketa.

## Dopune rječniku (`dict/hr-dopune.ts`)

Naše riječi kojih nema u hr-dictu (stručni i akademski nazivi) su u `dict/hr-dopune.ts`, pod licencom
repozitorija. hr-dict se ne mijenja. Provjera (`createSpeller` u editoru, `stvoriHrDictPogon` u Lekti) učitava
rječnik pa dopune (`dodajDopune`). Dopuna samo dodaje riječ i nikad ne mijenja presudu za riječ iz hr-dicta:
`Speller.addRoot` odbija postojeću riječ i svaki oblik koji rječnik već prihvaća, zastavicu bez pravila nastavka i
unos koji nije NFC.

Kako dodati riječ:

1. Nađi riječ u izvoru: Hrvatski pravopis (pravopis.hr), Hrvatski jezični portal (hjp.znanje.hr), Struna
   (struna.ihjj.hr) ili službeni naziv iz Narodnih novina. Bez izvora riječ ne ulazi. Ne dodaju se imena
   stvarnih studenata ni tekst iz stvarnih radova.
2. Nađi u `dict/hr_HR.dic` riječ iste paradigme (model), npr. `evaluacija/365` za `validacija`, i prepiši
   njezin broj zastavica.
3. Dodaj redak `riječ/broj` u `HR_DOPUNE` (abecedno, NFC) i redak `riječ, model, izvor, url` (tabovi) u
   `dict/hr-dopune-izvori.tsv`.
4. Dodaj nekoliko ručno zapisanih oblika u `OBLICI` u `ductura/hr-dopune.test.ts` i pokreni
   `pnpm --dir packages/lekta exec vitest run ductura/hr-dopune.test.ts ductura/hr-dict.test.ts ductura/pravopis.test.ts`.
   Test odbija riječ koju hr-dict već zna, krivo napisanu inačicu postojeće riječi (č/ć, s/š, z/ž, d/đ,
   dž/đ, ije/je), model s drugim zastavicama i riječ bez izvora.
