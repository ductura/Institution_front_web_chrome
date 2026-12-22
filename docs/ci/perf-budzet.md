# Proračun brzine kao vrata (CI-PERF-BUDZET)

Zadatak: Daniel 13. 12. 2026. („brutalnije”, t. 1). Na svakom vlaku sistemski prolaz mjeri brzinu editora na stvarnom stogu. Ako mjerenje prijeđe proračun, pada dio `sistem (3/3)`, s njim cijeli posao `sistem`, a tako i `ci-ok`.

## Što se mjeri

`e2e/sistem/perf-budzet.sistem.ts` radi u sistemskom prolazu (`sistem.yml`, posao `sistem` u `ci.yml`, dio `ci-ok`). Pokreće se na svakom vlaku `vlak/*`, na svakom pushu u bazu i na PR-u koji dira editor ili `e2e/sistem/`.

1. `demo-teacher` izradi izmišljeni kolegij, zadatak i kod za upis. `demo-student-12` se upiše i započne rad.
2. Student jednim lijepljenjem unese izmišljeni dokument od 500 odlomaka po 30 riječi (15 000 riječi). Test čeka potvrdu poslužitelja („Spremljeno na poslužitelju”).
3. Slijede **tri ponavljanja**. Svako radi u svježem kontekstu preglednika, bez lokalnog dnevnika, pa se rad čita s poslužitelja:
   - `otvaranjeMs`: vrijeme od početka navigacije na rad do trenutka kad editor prikazuje cijeli dokument (98 % odlomaka ili njihovih zamjenskih okvira);
   - `unosP95Ms`: p95 kašnjenja od pritiska tipke do iscrtavanja, za 4 naleta od po 30 znakova (70 ms između tipki, stanka 900 ms) usred dokumenta;
   - samo za informaciju, bez praga: `unosP50Ms` i `obradaP95Ms` (Event Timing, obrada događaja tipke).
   - `kalibracijaMs`: brzina runnera. Na praznoj stranici istog preglednika mjeri se stalni komad posla na glavnoj niti (sortiranje, dijeljenje teksta, izrada i raspored odlomaka), kao medijan pet krugova.
   - `otvaranjeNormMs` i `unosP95NormMs`: otvaranje i p95 unosa preračunati na referentni runner, na kojem kalibracija traje 100 ms (`mjera × 100 / kalibracijaMs`). **Pragovi vrijede za ove dvije mjere.**
4. Za svaku mjeru uzima se **medijan** triju ponavljanja. Šum se bilježi kao raspon triju vrijednosti podijeljen medijanom (`sum`). Sve to ide u `test-results/sistem/perf-budzet.json` (artifact `sistem-3`, prije 22. 12. 2026. `sistem`).

Test sam provjerava samo da je mjerenje potpuno: dokument ima barem 93 % od 15 000 riječi, izmjereno je barem 90 % utipkanih znakova, a i tekst i tipkanje stižu na poslužitelj. Proračun provjerava sljedeći korak.

Zašto preračun: prvih pet zelenih runova istog koda razlikovalo se oko 1,5 puta, ovisno o runneru (p95 unosa 29 do 47 ms, otvaranje 1,5 do 2,2 s). Šum unutar jednog runa bio je najviše 10 %. Uz sirove brojke prag „medijan + 20 %” srušio bi dva od tih pet zdravih runova. Mjerenje zapisuje i model CPU-a runnera (`runner.cpu`).

## Vrata

Korak „Proračun brzine (CI-PERF-BUDZET)” u `sistem.yml`, samo u dijelu 3/3, u kojem radi `perf-budzet.sistem.ts` (`scripts/ci/sistem-dijelovi.mjs`):

```sh
node scripts/ci/perf-budzet.mjs provjeri test-results/sistem/perf-budzet.json e2e/sistem/perf-budzet.json
```

Svaka mjera koja ima prag mora biti izmjerena i ne smije biti veća od praga. Inače korak ispiše `::error` i završi s izlaznim kodom 1. Mjera koja nema prag samo se prikaže u tablici sažetka runa. Korak se izvodi i kad je pao sam test (`!cancelled()`), pa se vidi i mjerenje koje nedostaje.

## Pragovi (jedna datoteka)

Svi pragovi su u `e2e/sistem/perf-budzet.json` (`pragovi`, u ms), zajedno s dodatkom (`dodatak`: 0,2) i podrijetlom (`izvor`: vrijednosti po runu, SHA-ovi i poveznice runova).

Prag je medijan zadnjih 5 zelenih runova uvećan za 20 % i zaokružen naviše na cijeli ms. Svaki run je već medijan triju ponavljanja.

Ponovni izračun (npr. kad namjerna promjena trajno promijeni brzinu):

```sh
# perf-budzet.json iz artifacta `sistem-3` (stariji runovi: `sistem`) zadnjih 5 zelenih runova sistema na bazi
for id in <run1> <run2> <run3> <run4> <run5>; do
  gh run download "$id" -n sistem-3 -D "perf/$id" || gh run download "$id" -n sistem -D "perf/$id"
done
node scripts/ci/perf-budzet.mjs pragovi e2e/sistem/perf-budzet.json $(find perf -path '*test-results/sistem/perf-budzet.json') > novi.json
```

Skripta traži barem 5 mjerenja i odbija mjerenje s namjernim usporenjem. Novi pragovi ulaze samo PR-om koji u opisu navodi brojke prije i poslije. CI ih nikad ne mijenja sam. Prag se ne podiže zato da bi crveni run prošao: sporiji rezultat popravlja se u editoru.

## Dokaz da namjerno usporenje ruši vrata

Ručni pokret `sistem.yml` (`workflow_dispatch`) ima dva ulaza koji postoje samo za taj dokaz. PR, push i vlak ih ne postavljaju (`workflow_call` ih nema), pa su ondje 0.

- `perf_uspori_unos_ms`: svaki pritisak tipke s ispisivim znakom zadrži glavnu nit toliko ms;
- `perf_uspori_otvaranje_ms`: odgovor `/api/v1/evidence/open` stiže toliko ms kasnije.

Usporenje se upisuje u mjerenje (`usporenje`) i u tablicu sažetka.

Dokaz uz uvođenje vrata (13. 12. 2026., pragovi 4758 / 93):

| Run | Usporenje | otvaranjeNormMs | unosP95NormMs | Ishod |
|---|---|---:|---:|---|
| [49043749707](https://github.com/ductura/Institution_front_web_chrome/actions/runs/49043749707) | unos 20 ms po tipki | 4261,7 | 101,3 | pad koraka proračuna (+8,9 %), svi testovi zeleni |
| [49043756313](https://github.com/ductura/Institution_front_web_chrome/actions/runs/49043756313) | otvaranje 1500 ms | 9784,9 | 67,4 | pad koraka proračuna (+105,7 %), 25 testova zeleno |

Ručne dokazne runove ne pokreći na headu otvorenog PR-a: crvena provjera `sistem` ostaje na tom commitu. Jedinični testovi `scripts/ci/perf-budzet.test.mjs` (u `pnpm test:helpers`) pokrivaju usporedbu, izračun pragova i odbijanje neispravnih datoteka.

## Ista mjerna podloga (ED-LIVE-MJERENJE, LEKTA-PRAVOPIS-BRZINA)

Sonde i statistika su u `e2e/sistem/perf-mjera.ts`: otvaranje (`installOpenProbe`, `readOpen`), unos (`startInputProbe`, `readInputProbe`, `keystrokeToPaint`), `stats`, `median`, izmišljeni dugi dokument (`longParagraphs`) i namjerno usporenje (`installSlowdown`). Sonde unosa iste su kao u `packages/app/e2e/editor-typing-latency.spec.ts` (PERF-1). Zadaci ED-LIVE-MJERENJE i LEKTA-PRAVOPIS-BRZINA uvoze ovaj modul i dodaju svoje mjere kao nova polja u `medijan`. Ako mjera treba postati vrata, dodaje se prag u istu datoteku proračuna.

## Runneri i prag otvaranja (ZEL-WEB-OTVARANJE-NORM, 17. 12. 2026.)

Main je 17. 12. pao na `otvaranjeNormMs` (856a4fe2: 4949,9 ms, 4e289bca: 4972,4 ms; prag je bio 4758 ms). Uzrok nije kod: oba crvena runa izvela su se na runneru `AMD EPYC 9V45`, a preračun na referentni runner na njemu pretjeruje (kalibracija je brža nego što je brzo cijelo otvaranje, jer otvaranje uključuje poslužitelj i mrežu koji se ne skaliraju s procesorom).

Izmjereno na 59 runova sistema (push i pull_request, 15. do 17. 12., bez namjernog usporenja), po modelu CPU-a:

| CPU | Runova | Kalibracija (ms) | Sirovo otvaranje (ms) | `otvaranjeNormMs` medijan | Raspon |
|---|---:|---:|---:|---:|---|
| AMD EPYC 9V74 | 19 | 48 | 2027 | 4142,5 | 3898,3–4397,7 |
| AMD EPYC 7763 | 15 | 56,6 | 2512 | 4461,5 | 4105,6–4541,9 |
| AMD EPYC 9V45 | 12 | 36 | 1700 | 4703 | 4311,6–5041,6 |
| Intel Xeon 8573C | 5 | 51,3 | 2291 | 4572,3 | 4463–4632,2 |
| Intel Xeon 6975P-C | 4 | 39,3 | 1686 | 4288,8 | 4155,8–4352,4 |
| Intel Xeon 6973P-C | 3 | 38,7 | 1879 | 4579,6 | 4518,4–4718,6 |

Isti kod daje 4,1 do 5,0 s ovisno o runneru; na 9V45 ima i starijih runova ispod sumnjivih commitova (25e118fb: 4633,9 ms; 7e1a0e39: 4703 ms; ac5e2377: 4807,9 ms). Sirovo otvaranje na 9V45 je najbrže (1,6 do 1,9 s), što isključuje usporenje koda. Prag po pravilu iz ovog dokumenta (medijan + 20 %) preračunan je na ovim runovima: 4758 → 5315 ms. `unosP95NormMs` ostaje 93 ms. Predloženo za kasnije: bolji preračun (npr. samo dio mjere skaliran kalibracijom) ili prag po modelu CPU-a.
