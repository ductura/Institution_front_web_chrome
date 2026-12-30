# Brza povratna informacija za web

## Tijekom razvoja

- Otvori PR kao nacrt (`gh pr create --draft`). Nacrt zadržava relevantne provjere tipova, klijenta i unit testove. Prvi pad zaustavlja ostale UI grupe nacrta. Crveni `ci-ok` u nacrtu je namjeran.
- Iz korijena pokreni `pnpm ci:quick` za Git provjeru razmaka, promijenjene Node testove u `test/unit` i povezane Vitest testove za `packages/app/src`. Nula pronađenih testova ne potvrđuje ispravnost izmjene.
- Uz instalirane preglednike pokreni `pnpm ci:quick --browser` za procijenjeni skup app testova. Trebaš dohvaćen `origin/main`. Usporedba uključuje lokalne promjene i nove datoteke. Nepoznata putanja, mješovita promjena s nepoznatim dijelom ili nečitljiv diff pri odabiru otvara cijeli skup. Nakon tri greške lokalni pregled završava.
- Za dosadašnji potpuni lokalni plan koristi `pnpm ci:local --changed`. Za spreman PR pokreni `gh pr ready`. Obvezan je zeleni `ci-ok` na zadnjoj verziji i propisani pregled kritičnih izmjena.

## Na GitHubu

Kad već rade barem tri izvršavanja CI-ja u ovom repozitoriju (uključujući tekuće), običan PR raspoređuje sve app testove u 12 grupa. Inače ih je 16, uključujući nedostupnost API-ja. To je procjena opterećenja. Kod manjeg broja grupa pojedinačni posao može trajati dulje. Vlakovi `vlak/*` i `claude/arh-vlak-*` zadržavaju 16 grupa kad je app potreban, pune dijagnostičke rezultate i obvezan sistemski prolaz. Na vlak stavljaj do osam kompatibilnih izmjena prema pravilima Ducture. Ponovna uporaba traži isto provjereno Git stablo i sve uspješne grupe.

Sažetak posla `changes` prikazuje predloženi opseg. Svaka app grupa s užim prijedlogom bilježi koliko bi neuspjelih testova ostalo izvan njega. Prekinute provjere daju nepotpune podatke. Procijeni najmanje 50–100 PR-ova, uključujući padove i promjene zajedničkih modula, prije odluke o užem opsegu. Nema automatskog prelaska na uži skup. `ci-ok` nikad ne uzima prijedlog kao dokaz prolaza.

Sažetak `ci-ok` prikazuje razmak između stvaranja i početka pojedinog posla te trajanje rada. Zbroj trajanja paralelnih poslova mjeri potrošnju, ne korisničko čekanje. Usporedi medijan i p90 vremena do završetka za slične PR-ove pri jednakom opterećenju. Ako opterećenje ne pada, vrati stalnih 16 grupa pozivom `matrix(false)` u `scripts/ci/ci-impact.mjs`.

Noćni CI priprema artefakt `pw-shard-timings` iz svih grupa uspješnog noćnog prolaza na glavnoj grani. Preuzmi ga s kartice Actions i pregledaj razliku u `scripts/ci/pw-shard-timings.json` u zasebnom PR-u. CI ostaje samo za čitanje. Dok prijedlog nije prihvaćen vrijedi tablica iz repozitorija.
