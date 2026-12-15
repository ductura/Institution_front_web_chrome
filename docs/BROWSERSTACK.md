# Ductura na fizičkim mobitelima

GitHub Actions → **BrowserStack mobile** u načinima `both`, `iphone` i `samsung` prvo otvara ogledni rad na stagingu. Za rad je potreban [BrowserStack Automate s mobilnim uređajima](https://www.browserstack.com/docs/automate/selenium/select-browsers-and-devices). Testovi troše minute na tom računu. Pokreću se jedan po jedan na iPhoneu 15 (iOS 17, Safari) i Samsungu Galaxy S23 (Android 13, Chrome).

## Samo reprodukcija na iPhoneu bez staginga

U **Actions → BrowserStack mobile → Run workflow** odaberi granu `main` i uređaj `iphone-replay`. Prazno polje `replay_pr` testira trenutni main. Za provjeru prije spajanja upiši broj otvorenog PR-a iz ovog repozitorija. Odaberi samo pregledani kod. U zapisniku posla `gate` provjeri SHA odabrane revizije. Vanjski forkovi i zatvoreni PR-ovi nisu dopušteni.

Izgradnja u poslu `player` nema pristup okruženju browserstack. Posao `mobile` koristi upravljačku skriptu s maina i preuzima samo paket reproduktora za preglednik. Test otvara `https://example.com/` radi sigurnog HTTPS konteksta za Web Crypto pa unutar iste kartice zamjenjuje sadržaj praznim dokumentom i ograničava mrežne zahtjeve. WebDriver prenosi testni paket tek u taj dokument. Ne učitava se ogledni rad, adresa staginga ostaje prazna i ne pokreće se tunel. Postojeće automatske provjere nakon objave ne pokreću ovaj način.

U BrowserStacku pogledaj projekt Ductura i snimku `Replay <broj pokretanja>-<pokušaj>`. Pokretanje troši minute GitHub Actionsa i BrowserStacka. Ne potvrđuje dohvat stvarnih zapisa, prijavu ni rad poslužitelja.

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

## Sesije u Safariju

Za provjeru sesija iPhone u istom pregledniku priprema praznu stranicu na HTTPS adresi navedenoj iznad. GitHub Actions iz odabrane revizije gradi komponentu N09Player i prenosi je na uređaj kroz WebDriver. Četiri izmišljene sesije nastaju u pregledniku. Dodatna stranica ne objavljuje se na stagingu. Ovaj korak ne provjerava prijavu ni dohvat zapisa iz API-ja.

U zapisniku potraži `session-1`, `session-2`, `pause`, `resume-pause`, `session-landscape`, `session-portrait` i `session-return`. Test koristi lijevi birač u Safariju. Provjerava napredovanje i mirovanje nakon dodira iste tipke, položaj nakon okretanja i povratak na početak prve sesije. Za pregled snimke u BrowserStacku odaberi Ductura i izgradnju `Staging <broj pokretanja>-<pokušaj>`. Dodatni koraci produljuju iPhone sesiju i mogu povećati potrošnju minuta. Samsung zadržava postojeći scenarij.

## Studentski editor na Samsungu bez staginga

Na grani `main` ručno odaberi `samsung-editor` i ostavi `replay_pr` prazno. Opcija `samsung` i dalje otvara staging. Izolirana provjera troši minute za jedan Galaxy S23 s Androidom 13 i Chromeom. Isti scenarij kao na iPhoneu koristi Androidov izbornik stila i provjerava stanje tipkovnice preko Appiuma. Traži oznake `editor-portrait`, `editor-landscape` i `editor-return`. Ograničenja izoliranog editora opisana u nastavku vrijede i za Samsung.

## Studentski editor na iPhoneu bez staginga

Nakon spajanja [popravka rotacije](https://github.com/ductura/Institution_front_web_chrome/pull/2263) i ove provjere u main, u **Actions → BrowserStack mobile → Run workflow** odaberi granu `main`, uređaj `iphone-editor` i ostavi `replay_pr` prazno. Druga grana ili broj PR-a ne pokreću ovaj uređaj. Pokretanje je ručno i troši minute BrowserStacka i GitHub Actionsa. Nije potrebna objava na Vercelu.

Test koristi iPhone 15 s iOS-om 17 i Safarijem. Prati snimku **Editor** u projektu Ductura. U zapisniku provjeri oznake `editor-portrait`, `editor-landscape` i `editor-return` te završni status posla.

1. Dodirni odlomak i upiši broj. Provjeri da iOS prikazuje tipkovnicu, a cijeli gumb za spuštanje tipkovnice stane u vidljivi dio zaslona.
2. Promijeni stil u „Poglavlje” pa natrag u „Tekst”. Odaberi izmišljeni izvor iz popisa i umetni navod.
3. Vrati fokus u tekst i okreni uređaj vodoravno. Provjeri tipkovnicu, uneseni broj, navod i jedan dostupan gumb od najmanje 44 × 44 px.
4. Spusti tipkovnicu, provjeri njezin nestanak u iOS-u i vrati uređaj u uspravni položaj. Provjeri povratak navigacije, broj i navod.

Paket se gradi bez pristupa okruženju browserstack. Koristi isti izolirani HTTPS dokument kao reproduktor, bez tunela i adrese staginga. Pokreće editor formata v4, EditorPanelLayout, StudentDock i CiteDialog s jednim izmišljenim izvorom u memoriji. Gornja traka je pojednostavljena, bočni paneli izostavljeni, a veza s poslužiteljem isključena. Test ne potvrđuje prijavu, spremanje, dostupnost funkcija u starijim formatima ni vizualnu jednakost cijelog radnog prostora.
