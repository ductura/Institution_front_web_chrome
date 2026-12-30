# Brza povratna informacija za web

## Tijekom razvoja

- Otvori PR kao nacrt (`gh pr create --draft`). Nacrt zadržava relevantne provjere tipova, klijenta i unit testove. Prvi pad zaustavlja ostale UI grupe nacrta. Crveni `ci-ok` u nacrtu je namjeran.
- Iz korijena pokreni `pnpm ci:quick` za Git provjeru razmaka, promijenjene Node testove u `test/unit` i povezane Vitest testove za `packages/app/src`. Nula pronađenih testova ne potvrđuje ispravnost izmjene.
- Uz instalirane preglednike pokreni `pnpm ci:quick --browser` za procijenjeni skup app testova. Trebaš dohvaćen `origin/main`. Usporedba uključuje lokalne promjene i nove datoteke. Nepoznata putanja, mješovita promjena s nepoznatim dijelom ili nečitljiv diff pri odabiru otvara cijeli skup. Nakon tri greške lokalni pregled završava.
- Za dosadašnji potpuni lokalni plan koristi `pnpm ci:local --changed`. Za spreman PR pokreni `gh pr ready`. Obvezan je zeleni `ci-ok` na zadnjoj verziji i propisani pregled kritičnih izmjena.

## Na GitHubu

Funkcionalni testovi rade u četiri Playwright grupe. Svaka grupa dobije dio istog skupa testova. Pad jedne grupe ne prekida ostale. Lokalno ih CI izvršava zajedno kao 1/1. Poslovi `changes` i `test` izostavljaju `docs/snimke/` pri preuzimanju. Obvezni posao `integrity` provjerava završetke redaka u cijelom indeksu i za dokumentaciju. Kada se traže funkcionalni testovi, pokreće i pomoćne testove. Za ponovnu uporabu rezultata trebaju uspjeti sve četiri grupe i pomoćni testovi.

Od 60 paralelnih poslova koje dijeli organizacija app u pravilu koristi 16. Kad je posao `changes` čekao barem 60 sekundi na početak rada, običan PR raspoređuje iste app testove u 12 grupa. To je procjena opterećenja jer čekanje uključuje i pripremu runnera. Bez podataka ostaje 16 grupa. Vlakovi `vlak/*` i `claude/arh-vlak-*` zadržavaju 16 grupa kad je app potreban, pune dijagnostičke rezultate i obvezan sistemski prolaz. Na vlak stavljaj do osam kompatibilnih izmjena prema pravilima Ducture. Ponovna uporaba traži isto provjereno Git stablo i sve uspješne grupe.

Sažetak posla `changes` prikazuje predloženi opseg. Svaka app grupa s užim prijedlogom bilježi koliko bi neuspjelih testova ostalo izvan njega. Prekinute provjere daju nepotpune podatke. Procijeni najmanje 50–100 PR-ova, uključujući padove i promjene zajedničkih modula, prije odluke o užem opsegu. Nema automatskog prelaska na uži skup. `ci-ok` nikad ne uzima prijedlog kao dokaz prolaza.

Sažetak `ci-ok` prikazuje razmak između stvaranja i početka pojedinog posla te trajanje rada. Zbroj trajanja paralelnih poslova mjeri potrošnju, ne korisničko čekanje. Usporedi medijan i p90 vremena do završetka za slične PR-ove pri jednakom opterećenju. Ako opterećenje ne pada, vrati stalnih 16 grupa pozivom `matrix(false)` u `scripts/ci/ci-impact.mjs`.

Noćni CI priprema artefakt `pw-shard-timings` iz svih grupa uspješnog noćnog prolaza na glavnoj grani. Preuzmi ga s kartice Actions i pregledaj razliku u `scripts/ci/pw-shard-timings.json` u zasebnom PR-u. CI ostaje samo za čitanje. Dok prijedlog nije prihvaćen vrijedi tablica iz repozitorija.
