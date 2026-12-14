# Ductura na fizičkim mobitelima

GitHub Actions → **BrowserStack mobile** otvara samo ogledni rad na stagingu. Za rad je potreban [BrowserStack Automate s mobilnim uređajima](https://www.browserstack.com/docs/automate/selenium/select-browsers-and-devices). Testovi troše minute na tom računu. Pokreću se jedan po jedan na iPhoneu 15 (iOS 17, Safari) i Samsungu Galaxy S23 (Android 13, Chrome).

## Prvo pokretanje

1. U postavkama repozitorija pod **Environments** izradi okruženje `browserstack`. Dopusti objave samo s grane `main`.
2. U to okruženje kao dvije zasebne tajne upiši `BROWSERSTACK_USERNAME` i `BROWSERSTACK_ACCESS_KEY` iz postavki računa. Ne upisuj ih u kod, PR ili razgovor. Koristi se postojeća tajna repozitorija `STAGING_URL` za Vercel.
3. Nakon spajanja u glavnu granu odaberi **Actions → BrowserStack mobile → Run workflow → main**. Prvo pokretanje obavi ručno.
4. U [BrowserStack Automate](https://automate.browserstack.com/) otvori projekt Ductura. Naziv provjere sadrži broj pokretanja GitHub Actions i broj pokušaja. U snimci provjeri prikaz tipkovnice, vidljivost kursora, raspored nakon okretanja i pristup kontrolama. Usporedi snimke s prototipom pri istom sadržaju.

BrowserStack dobiva adresu staginga i može zabilježiti snimku oglednog rada. GitHub ne sprema snimke. Test se ne prijavljuje, ne otvara stvarne radove i ne šalje predaju.

## Automatska provjera

U **Settings → Secrets and variables → Actions → Variables** postavi varijablu repozitorija `BROWSERSTACK_AFTER_DEPLOY` na `true` tek kad želiš automatsko trošenje minuta. Ukloni je za povratak na ručno pokretanje. Provjera čeka uspješan posao **Deploy to staging**. Preskočena objava ne pokreće uređaje. Test otvara trenutačnu adresu staginga. Nova objava tijekom provjere može promijeniti sadržaj te adrese.

## Što se provjerava

- Otvaranje oglednog rada, unos probnog teksta i prikaz tog teksta u mentorskom načinu samo za čitanje.
- Povijest i reprodukcija poslanih verzija od V1 do kraja, očuvanje prikazane verzije nakon okretanja u oba smjera te povratak u uređivanje.
- Širina stranice u šest kontrolnih točaka. Uspjeh sam po sebi ne dokazuje vizualnu jednakost ni prikaz softverske tipkovnice. Zasebni testovi `packages/app/e2e/replay-roles.spec.ts` pokrivaju pojedinačne promjene uz simulirani API.

Ako odabrani uređaj nije dostupan, provjeri plan i kombinaciju uređaja i sustava u BrowserStacku. Uređaji se biraju u `scripts/ci/browserstack.mjs`. Ako okretanje nije podržano, test pada. Ne zamjenjuje ga simulirana promjena širine.
