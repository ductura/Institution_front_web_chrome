# Brza povratna informacija za web

## Tijekom razvoja

- Otvori PR kao nacrt (`gh pr create --draft`). Nacrt zadržava relevantne provjere tipova, klijenta i unit testove. Prvi pad zaustavlja ostale UI grupe nacrta. Crveni `ci-ok` u nacrtu je namjeran.
- Iz korijena pokreni `pnpm ci:quick` za Git provjeru razmaka, promijenjene Node testove u `test/unit` i povezane Vitest testove za `packages/app/src`. Nula pronađenih testova ne potvrđuje ispravnost izmjene.
- Uz instalirane preglednike pokreni `pnpm ci:quick --browser` za procijenjeni skup app testova. Trebaš dohvaćen `origin/main`. Usporedba uključuje lokalne promjene i nove datoteke. Nepoznata putanja, mješovita promjena s nepoznatim dijelom ili nečitljiv diff pri odabiru otvara cijeli skup. Nakon tri greške lokalni pregled završava.
- Za dosadašnji potpuni lokalni plan koristi `pnpm ci:local --changed`. Za spreman PR pokreni `gh pr ready`. Obvezan je zeleni `ci-ok` na zadnjoj verziji i propisani pregled kritičnih izmjena.

## Na GitHubu

Posao `quick` kreće odmah na PR-u i pri slanju na main. Provjerava razmake u izmjenama, sintaksu promijenjenih JS, TS i YAML datoteka te pokreće do četiri susjedne datoteke app testova i kratke regresijske testove. Na PR-u uspoređuje predloženo spajanje s prvim roditeljem. Posao ima dvije minute od početka rada na runneru. Čekanje u redu može produljiti odziv. Prekoračenje vremena vidljivo je kao neuspjeh. Puni CI radi paralelno. Za `ci-ok` moraju proći i `quick` i sve ostale potrebne provjere.

Sistemski testovi koriste četiri izolirana stoga. Ponovna uporaba traži sve četiri uspješne grupe na provjerenom stablu.

Funkcionalni testovi rade u četiri Playwright grupe. Svaka grupa dobije dio istog skupa testova. Na punom prolazu Playwright najprije popiše dodijeljene testove. Grupa instalira samo one stvarne kanale Chrome i Edge koje popis traži. Sam test koristi nepromijenjeni odabir `--shard`. Različite Vite konfiguracije imaju zasebne predmemorije po radniku. Pad jedne grupe ne prekida ostale. Lokalno ih CI izvršava zajedno kao 1/1. Poslovi `changes` i `test` izostavljaju `docs/snimke/` pri preuzimanju. Obvezni posao `integrity` provjerava završetke redaka u cijelom indeksu i za dokumentaciju. Kada se traže funkcionalni testovi, pokreće i pomoćne testove. Za ponovnu uporabu rezultata trebaju uspjeti sve četiri grupe i pomoćni testovi.

Za raspodjelu 60 zajedničkih mjesta posao `build` nakon predaje artefakta broji poslove koji rade ili čekaju u drugim pokretanjima ovog repozitorija. Provjerava posljednjih 50 pokretanja i dohvaća popise poslova za najviše četiri aktivna pokretanja. To je procjena jer se stanje mijenja, a ostali repozitoriji u organizaciji nisu uključeni.

- Drugi CI koji još čeka početak ili priprema matricu u poslu `changes` ili `build` računamo kao barem 24 posla. Tako dva istodobna PR-a ne planiraju oba najveću matricu dok se testovi još ne vide u redu. Procjena vrijedi samo za ovaj repozitorij.
- Za ostale poslove istog prolaza ostavlja se 20 mjesta. Uz 0–4 druga posla app dobiva 36 grupa, uz 5–8 dobiva 32, a uz 9–12 dobiva 28. To je procjena pri planiranju. Drugi repozitoriji mogu naknadno zauzeti slobodna mjesta.
- Kad su barem 24 druga posla aktivna ili na čekanju, običan PR dobiva 20 grupa. Vlakovi i `main` tada imaju 24.
- Inače se koriste 24 grupe, uključujući nedostupne ili nepotpune podatke, više od četiri druga aktivna pokretanja različitih vrsta ili istek tri sekunde za dohvat.

Za pet ili više drugih aktivnih CI prolaza koristimo raspodjelu za veliko opterećenje. To nije rezervacija na razini organizacije.

Procjena trajanja po datoteci koristi zbroj medijana uspješnih testova iz prolaza 52890131486, 52892263751, 52893364956 i 52896940190. Starije procjene ostaju za nepotpune uzorke i promjene do 10 % ili dvije sekunde. Plan prvo raspoređuje najdulje datoteke. Ako je datoteka dulja od dvije minute ili od trećine procijenjenog rada jedne grupe (udio jednog od tri paralelna Playwright procesa) i naslovi jednoznačno određuju testove, raspoređuje i pojedinačne testove. Ponovna uporaba traži sve uspješne grupe jedne potpune matrice na istom provjerenom Git stablu.

Za push na `main` postoje dvije grupe prema parnosti broja pokretanja workflowa. Svaka dopušta jedan aktivan prolaz. I PR-ovi troše brojeve pa dva uzastopna spajanja mogu završiti u istoj grupi. GitHub tada čuva aktivni prolaz i samo najnoviji na čekanju u toj grupi. Poslovi iznad kapaciteta čekaju. Vlakovi `vlak/*` i `claude/arh-vlak-*` zadržavaju pune dijagnostičke rezultate i obvezan sistemski prolaz. Na vlak stavljaj do osam kompatibilnih izmjena prema pravilima Ducture.

Tri grupe usporedbe referentnih snimki rade jedna za drugom. Završni `ci-ok` koristi `ubuntu-slim`. App, katalog i funkcionalne grupe koriste službenu Playwright sliku za Ubuntu 24.04 s ugrađenim preglednicima i ovisnostima. Pri nadogradnji Playwrighta provjeri digest Microsoftove slike za novu verziju, ažuriraj sva četiri posla i test `ci-install-deps`. Sistemski testovi s vlastitim stogom ostaju na izvornom runneru uz potpisane APT izvore.


Sažetak posla `changes` prikazuje predloženi opseg. Svaka app grupa s užim prijedlogom bilježi koliko bi neuspjelih testova ostalo izvan njega. Prekinute provjere daju nepotpune podatke. Procijeni najmanje 50–100 PR-ova, uključujući padove i promjene zajedničkih modula, prije odluke o užem opsegu. Nema automatskog prelaska na uži skup. `ci-ok` nikad ne uzima prijedlog kao dokaz prolaza.

Sažetak `ci-ok` prikazuje razmak između stvaranja i početka pojedinog posla te trajanje rada. Zbroj trajanja paralelnih poslova mjeri potrošnju, ne korisničko čekanje. Usporedi medijan i p90 vremena do završetka za slične PR-ove pri jednakom opterećenju.

Noćni CI priprema artefakt `pw-shard-timings` iz svih grupa uspješnog noćnog prolaza na glavnoj grani. Preuzmi ga s kartice Actions i pregledaj razliku u `scripts/ci/pw-shard-timings.json` u zasebnom PR-u. CI ostaje samo za čitanje. Dok prijedlog nije prihvaćen vrijedi tablica iz repozitorija.
