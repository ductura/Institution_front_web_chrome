# src/client

Jedini put kojim web zove API (DAN-752, web 2.c3). Poziv ide kroz klijent generiran iz ugovora `@ductura/contracts` ([ductura/Institution_server `packages/contracts`](https://github.com/ductura/Institution_server/blob/main/packages/contracts/README.md)).

| Datoteka                 | Što                                                                                                                                                                                                                                                                                            |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `api.ts`                 | `createApi()`: generirani `createClient` iste domene. Ulaz se jednom kopira kao JSON i šalje se samo ta kopija. Ulaz koji krši ugovor (`validateInput`) ili sadrži polje koje ugovor ne imenuje ne ide na mrežu (`client_rejected`). Odgovor 2xx mora točno odgovarati shemi iz `openapi/v1.json` paketa; nepoznato polje, krivi tip, neprijavljen status ili tijelo koje nije JSON daju `unexpected`. |
| `session-marks.ts`, `session-end.ts` | Doslovni prijenos iz Ductusa 0cdb0f1 (F-5, D-118): oznake sesije u `localStorage` i kolačićima te slušanje kraja sesije u kartici. Ne zovu API. Razlika od izvora je samo u `session-end.ts`: `globalThis.window` i destrukturirani `data` poruke, jer skener zabrane poziva oba izvorna oblika čita kao zaobilaženje. |
| `comments.ts`, `revision-requests.ts` | Prijenos iz Ductusa 0cdb0f1 (B-10, DAN-314) s istim sučeljem; komponente ih uvoze bez izmjena. Poziv ide kroz `createApi` na `collaboration.comments.post` i `collaboration.revision-requests.post` (`/api/v1/<ruta>/{action}`), a ne vlastitim zahtjevom. Svaka funkcija ima neobvezni zadnji argument `ApiOptions` (testovi, drugo podrijetlo). Ulaz koji ugovor odbija ne ide na mrežu: kod upisa je to `invalid`, kao serverski 422. Provjera tipova ide kroz `tsconfig.ductus.json` (bez `noUncheckedIndexedAccess`, kao Ductus, `packages/editor-core` i `src/domain`, DAN-990). |
| `evidence-ingest.ts`     | Prijenos iz Ductusa 0cdb0f1 (F-8 3c, B-8, WEB-38) s istim sučeljem. `openWork` ide na `evidence.open.post` pod protokolom „1”, a `commitEvidence` ide na `evidence.commit.post`. Oba poziva idu kroz `createApi` s opcijom `protocol`, nikad vlastitim zahtjevom. Protokol kartice počinje na „2” (202 `pending_signature` zadržava redak i šalje se isti ključ). Na 426 `upgrade_required` isto tijelo ide još jednom pod „1”, i kartica ostaje na „1”. Odgovor se čita samo ako je točno oblik iz ugovora za taj status. SYNCED traži potpisanu potvrdu koja se provjerava ključem s rute za otvaranje i nosi hash poslanog odsječka (F-3). Ulaz koji ugovor odbija ne ide na mrežu (`invalid`), a odgovor koji nije JSON zadržava redak i ne utvrđuje protokol. Uvozi `packages/editor-core` relativno, a njegov `@/lib/i18n/hr` razrješavaju `vitest.config.ts` i `tsconfig.ductus.json`. |
| `cloud-import.ts`        | Čitanje spremljenih verzija iz OneDrivea/SharePointa (`microsoft`) i Google Drivea (`google`), F4-PM2-R21 (M8.11): `cloudProviders`, `connectCloud`, `disconnectCloud`, `cloudVersions`, `previewCloudVersion`. Sve ide kroz `createApi` (`cloud-imports.*`, `work.cloud-imports.*`); oznaka datoteke koja ne odgovara ugovoru ne ide na mrežu. Pregled je isti oblik kao kod `import.ts`, a tekst ulazi tek kroz `confirmImport`. |
| `dictation.ts`           | Diktiranje u rad (DIKTAT-GOVOR-WEB-LOGIKA, ruta `work.dictation.post`): odsječak govora kao WAV 16 kHz ide našem poslužitelju, natrag dolazi hrvatski tekst. `offered()` pita je li diktiranje uključeno tijelom koje nije zvuk, pa prepoznavanje ne kreće. Ne sprema ni zvuk ni tekst. Mikrofon i upis u rad su u `src/components/editor/addons/dictation/`. |
| `online-status.ts`       | Prijenos iz Ductusa 0cdb0f1 (F-8, DAN-211, WEB-38): mreža preglednika kao React stanje. Server i prvi render kažu „na mreži”. Jedina razlika je `globalThis.window`, zbog skenera. Paket ima samo `@types/react`. U aplikaciji se `react` razrješava iz korijena, pa React postoji u jednoj kopiji. |
| `schema-check.ts`        | Mala provjera JSON Scheme, samo ključne riječi koje ugovor koristi. Bez Ajv-a, jer on kompilira kroz `new Function`, a to strogi CSP ne dopušta. Nepoznata ključna riječ ili format baca grešku.                                                                                                      |
| `declaration.ts`, `declaration-fake.ts` | AI dio izjave (S31-AI, N-AI-ATT, WEB-1209) iza porta `DeclarationPort`: čitanje za studenta, potvrda priloga i čitanje za nastavnika. Stvarni adapter `createDeclarationPort` ide kroz `createApi` na `student.declaration.get`, `student.declaration.put` i `teacher.declaration.get` (declaration-v1, SRV-1210 do SRV-1214), a `createFakeDeclaration` ostaje za testove i katalog. Lažnjak odbija potvrdu bez obveznog razgovora i vraća `stale` kad se razgovor promijenio nakon pregleda. Nastavnik dobiva samo priložene razgovore do potvrđene poruke, bez traga ostalih (D-41). |
| `provenance.ts`, `provenance-fake.ts` | Način unosa teksta predane verzije (WEB-1220, N-AI-ATT varijanta U) iza porta `ProvenancePort`: jedno čitanje, isto za studenta i nastavnika, bez uloge, praga i sortiranja. Prijedlog ugovora `provenance-share-v1` (SRV-1220) još nije odobren, a ruta (SRV-1221) nije spojena, pa port implementira samo lažni `createFakeProvenance` s izmišljenim zapisom prema vektoru 9.1. |
| `*.test.ts`              | Vektori ugovora nad lažnim serverom iz `@ductura/test-fakes`, negativni slučajevi odgovora i ulaza, pokrivenost sheme, zabrana izravnog poziva i konfiguracija registra.                                                                                                                                |

## Zabrana poziva mimo klijenta

`no-direct-api.test.ts` čita svaki izvor koji ide u preglednik (`src`, `public`, `packages`, `catalog`, `app`; JS, TS, HTML, SVG, CSS). Prije provjere tekst normalizira: dekodira escape nizove i HTML entitete, briše komentare i spaja dijelove stringova. Pada na mrežne primitive (`fetch`, `XMLHttpRequest`, `sendBeacon`, `EventSource`, `WebSocket`, workere, Cache API), zaobilaženje imena (izračunati ili prepisani globalni objekt, `Reflect`, `eval`, `Function`, `.constructor`, timer sa stringom, kod iz `data:`/`blob:`), elemente koji šalju zahtjev (forma, slika, `src`/`href`, `ping`, `window.open`, `location`), izravan uvoz `@ductura/contracts` ili `@ductura/test-fakes`, uvoz testne datoteke i URL `/api`. Vanjski uvoz mora biti na popisu dopuštenih. Ovo je tekstualna provjera, ne AST lint (web još nema ESLint), pa review i dalje čita novi kod. Iznimka je samo `api.ts`, uz zatvoren popis (`EXCEPTIONS`):

- `public/app.js`: npm kostur zove svoj memorijski `/api/documents`, koji nije u ugovoru, do E-0.3. Dopuštena su samo njegova postojeća tri poziva.

**Zaglavlje `ductus-protocol` (Ductus#2028, w1119h).** `evidence/open`, `evidence/commit`, `evidence/replay`, `submission` i `live` GET traže zaglavlje `ductus-protocol` (ductura/Institution_server [`docs/vs1-rute.md`](https://github.com/ductura/Institution_server/blob/main/docs/vs1-rute.md)), a `RequestSpec` ugovora još nema zaglavlja. Umjesto ranije zapisane iznimke (izravni poziv izvan `api.ts`) `createApi` dobiva opciju `protocol`. Šalje je samo rutama iz zatvorenog popisa `PROTOCOL_ROUTES`; `protocol.test.ts` ga uspoređuje sa zaglavljima vektora. S tom opcijom greška takve rute zadržava i tijelo (`errorBody`), ali samo ako je točno tijelo koje ugovor navodi za taj status. Tako 409 `stale_base` nosi stanje rada, a 503 svoj `stage`. Bez opcije `createApi` radi kao prije. `Origin` i kolačić iste domene preglednik šalje sam. Popis iznimaka u `no-direct-api.test.ts` zato ostaje samo `public/app.js`.

**Izuzeta pravila (`WAIVED_RULES`).** Zatvoren popis „put → `{ rules, sha256 }`” za doslovno prenesen kod (Ductus#2028 c.6989236137). Prazan je dok te datoteke ne stignu. Izuzeće skida samo navedena pravila i vrijedi samo dok je SHA-256 sadržaja datoteke jednak zapisanome. Jamstvo je „cijela datoteka pregledana i zamrznuta”: svaka promjena bilo kojeg bajta traži novi pregled i novi sažetak. Sva ostala pravila, i mrežna, vrijede i za navedenu datoteku, a pravila o uvozu (neodobreni vanjski uvoz, `test file import`, `test fakes`, `@ductura/contracts` izvan `api.ts`) ne mogu se izuzeti, jer sažetak ne zamrzava uvezeni modul. Problem je, i tada se ništa ne skida:
- zastarjeli sažetak;
- datoteka koja se ne provjerava (ne postoji, `api.ts`, `EXCEPTIONS`);
- pravilo bez pogotka ili nepoznato pravilo;
- ključ koji nije POSIX, nije string ili je skriven;
- popis s prototipom koji nije `Object.prototype`;
- unos koji nije običan objekt s točno `{ rules, sha256 }` kao vlastitim podatkovnim poljima (64 heks znaka malim slovima, neprazan popis različitih pravila).

Bilo koji problem u popisu znači da se ne skida nijedno izuzeće.

Sažetak se računa nad sadržajem u kojem je `\r\n` zamijenjen s `\n`, pa Windows checkout daje isti sažetak. To nije Git blob SHA. Za datoteku bez CRLF jednak je `sha256sum`. Inače se računa ovom naredbom za bash (na Windowsu u Git Bashu):

```bash
node -e 'const b=require("fs").readFileSync(process.argv[1]);console.log(require("crypto").createHash("sha256").update(Buffer.from(b.toString("latin1").replaceAll("\r\n","\n"),"latin1")).digest("hex"))' <put>
```

**Izuzeta pravila (`WAIVED_RULES`).** Zatvoren popis „put → `{ rules, sha256 }`” za doslovno prenesen kod (Ductus#2028 c.6989236137). Prazan je dok te datoteke ne stignu. Izuzeće skida samo navedena pravila i vrijedi samo dok je SHA-256 sadržaja datoteke jednak zapisanome. Jamstvo je „cijela datoteka pregledana i zamrznuta”: svaka promjena bilo kojeg bajta traži novi pregled i novi sažetak. Sva ostala pravila, i mrežna, vrijede i za navedenu datoteku, a pravila o uvozu (neodobreni vanjski uvoz, `test file import`, `test fakes`, `@ductura/contracts` izvan `api.ts`) ne mogu se izuzeti, jer sažetak ne zamrzava uvezeni modul. Problem je, i tada se ništa ne skida:
- zastarjeli sažetak;
- datoteka koja se ne provjerava (ne postoji, `api.ts`, `EXCEPTIONS`);
- pravilo bez pogotka ili nepoznato pravilo;
- ključ koji nije POSIX, nije string ili je skriven;
- popis s prototipom koji nije `Object.prototype`;
- unos koji nije običan objekt s točno `{ rules, sha256 }` kao vlastitim podatkovnim poljima (64 heks znaka malim slovima, neprazan popis različitih pravila).

Bilo koji problem u popisu znači da se ne skida nijedno izuzeće.

Sažetak se računa nad sadržajem u kojem je `\r\n` zamijenjen s `\n`, pa Windows checkout daje isti sažetak. To nije Git blob SHA. Za datoteku bez CRLF jednak je `sha256sum`. Inače se računa ovom naredbom za bash (na Windowsu u Git Bashu):

```bash
node -e 'const b=require("fs").readFileSync(process.argv[1]);console.log(require("crypto").createHash("sha256").update(Buffer.from(b.toString("latin1").replaceAll("\r\n","\n"),"latin1")).digest("hex"))' <put>
```

**Razdjelnici putanja.** Skener uspoređuje putanje u POSIX obliku. Na Windowsu se `\` čita kao `/`, pa `EXCEPTIONS`, `CONFIG` i `packages/` daju isti ishod kao na Linuxu. Drugdje je `\` dio imena, pa skenirana putanja s `\` ruši test. Ključ popisa mora već biti u POSIX obliku, jer bi na Linuxu ključ s `\` čitao drugu datoteku. Dva ključa koja daju isti put su greška. Pravilo uvoza testne datoteke prihvaća oba razdjelnika i ne razlikuje velika i mala slova imena mapa (`E2E`, `Dist`), jer ih Windows ne razlikuje. Popis datoteka gradi jedna funkcija (`scannedFiles`) s ubrizganim datotečnim sustavom i `node:path`. CI radi na Linuxu, pa test istu funkciju pušta s `path.win32` kroz stvarno stablo repoa i kroz sintetičko stablo (`C:\`, UNC, završni razdjelnik).

Testne datoteke i `e2e/` kataloga ili paketa se ne čitaju, jer pokreću aplikaciju, a nisu njezin dio. Datoteka aplikacije ne smije uvesti testnu datoteku. Alati u korijenu (`dev-server.mjs`, `playwright.config.js`) također nisu kod aplikacije.

**Baseline (`no-direct-api.baseline.json`).** Datoteke koje već krše pravilo (stari Next kod u `src/app` i `src/components`) popisane su s imenima pravila koja skener za njih prijavljuje. Test pada na svaki nalaz izvan baselinea i na unos koji više ne krši navedeno pravilo; `api.ts` i datoteke iz `EXCEPTIONS` ne smiju biti u njemu. Novi unos odlučuje samo Daniel; novi kod ga ne proširuje.

## Paketi i registar

- `@ductura/contracts` i razvojni paket `@ductura/test-fakes` instaliraju se bez tokena iz javnih izdanja repozitorija `ductura/Institution_server`. Aktualne verzije i URL-ovi navedeni su u [`package.json`](./package.json), a [`pnpm-lock.yaml`](./pnpm-lock.yaml) bilježi točan URL i integritet paketa. Pri promjeni verzije ažuriraju se manifest, lockfile i provjere ugovora.

Javno izdanje se privremeno dopunjuje generiranim izvatkom iz `Institution_server` (zaglavlje [`migration-contract-types.generated.ts`](./migration-contract-types.generated.ts) navodi commit i verziju API-ja svake dopune). Izvadak se ne uređuje ručno: orkestrator ga osvježava iz `openapi/v1.json` SRV baze (`izvadak-ugovora.mjs`), a pisac spaja njegovu granu. `createApi` koristi lokalne tipove, zatvorene sheme i vektore iz `migration-contract*.generated.*` za operacije kojih javno izdanje nema. Pri prelasku na objavljeni paket s tim ugovorima ukloniti izvadak i privremenu granu u `createApi` te uskladiti vektore s izdanjem.
- Ostale ovisnosti su prikvačene na točne verzije s npm registra.
- `.npmrc` i dalje sadrži samo registar opsega `@ductura` (`https://npm.pkg.github.com`) i nijedan token. Za ova dva paketa se ne koristi. Novi `@ductura/*` paket naveden brojem verzije, a ne URL-om, išao bi kroz GitHub Packages i tražio bi token. Test `registry-config.test.ts` to ne dopušta.
- U CI-ju (`.github/workflows/ci.yml`, posao `ui`, dio `checks`) korak „Install src/client (GitHub Packages, read only)” još dobiva token posla s `packages: read`, iako ga više ne treba; provjere klijenta (`typecheck`, `test`) pokreću se u istom dijelu kad promjena dira `src/client/`. Uklanjanje je zaseban PR. Taj korak radi s `--ignore-scripts`, a checkout ne čuva git vjerodajnice (`persist-credentials: false`). Svaki workflow ima izričit `permissions: contents: read`.
- Paket ima vlastiti lockfile (`pnpm-lock.yaml`, pnpm 10.33.0) i instalira se s `pnpm install --ignore-workspace`.

## Istek sesije (DAN-1062)

Nijedna ruta ugovora još ne navodi `session_expired` (S-1D-d), pa ga generirani klijent vraća kao `unexpected`. `createApi` ga vraća kao `{ ok: false, status: 401, code: "session_expired" }` (tip `SessionExpired`) kad je klijent dao točno `401 unexpected`, tijelo je JSON (ista provjera `content-type` kao u klijentu), prvi string među vlastitim poljima `code`, `error`, `status` je kod unosa iz `@ductura/contracts/errors/catalog.json`, a ruta u ugovoru ima 401 i nije `auth.*`. Status, kod i ključ poruke (`SESSION_EXPIRED_ENTRY`) čitaju se iz kataloga; ako katalog nema točno jedan unos s kodom `session_expired` ili mu status nije 401, modul se ne učita (drugi unosi 401, npr. `unauthenticated`, su dopušteni). Čitaju se samo vlastita polja tijela, i samo kod odgovora 401. Svaki drugi odgovor je točno ono što daje generirani klijent (`session-expired.test.ts`, diferencijalno). Lažni server nema vektor s tim kodom, pa test šalje isti oblik na žici kao njegovo odbijanje.

## Poveznica za prijavu (DAN-1081)

`signInHref(returnTo?)` daje relativnu poveznicu iste domene na rutu `auth.login.get`. Putanju i ime parametra `returnTo` čita iz `openapi/v1.json` ugovora; ako ugovor nema točno jednu takvu GET rutu s tim parametrom, modul se ne učita. `returnTo` ulazi u poveznicu samo ako ga zadrži pravilo jednako serverskom `safeReturnTo` ([`server/session/return-to.ts` u `Institution_server`](https://github.com/ductura/Institution_server/blob/main/server/session/return-to.ts)), u obliku koji bi server vratio; sve ostalo daje poveznicu bez njega. Server granicu od 512 znakova provjerava prije normalizacije, a normalizacija postotno kodira (`č` postaje šest znakova), pa kad bi normalizirani oblik prešao granicu, poveznica nosi ulaz kakav je dan: server ga normalizira u isto odredište. Funkcija ne baca. Server `returnTo` provjerava ponovno, pa je ovo obrana u dubini, nikad šira od serverske (`sign-in-href.test.ts`).

## Sesija fronta institucije (#2028 c.6993786629 §3.3)

`readSession()` čita `GET /api/v1/me` kroz `createApi("profile.me.get")`, s `credentials: "include"`, pa odgovor prolazi provjeru zatvorenog ugovora prije nego što ga ljuska vidi. 200 po ugovoru znači da je korisnik prijavljen, i kad je `roles` prazan (zaslon nepotvrđenog računa). 401 znači da nije prijavljen, a 403 da nema ulogu; oboje se čita iz statusa na žici, pa vrijedi i kad se tijelo ne može pročitati. Sve ostalo, uključujući 200 izvan ugovora, znači da sesija nije dostupna. `parseSession` iz tog tijela čita uloge, ime, ustanovu te `operator` i `appAdmin`, koji vrijede samo kad su točno `true`. Dok izvadak ne stigne na API 1.409.0, `currentResponseSchema` dopušta prazan `roles` te neobavezna polja `operator` i `appAdmin`. `goToSignIn(here)` vodi na `signInHref(here)`. `signOut()` ide kroz `auth.logout.post` iz ugovora. `leaveFor(href)` je jedini izlaz iz aplikacije, jer `no-direct-api.test.ts` zabranjuje `location.assign` izvan ove datoteke.

## Granice generiranog klijenta

- U pregledniku je svako preusmjeravanje ručno i neprozirno (`opaqueredirect`), pa generirani klijent svaki 3xx na rutama prijave javlja kao `ok: true, status: 303`. Zaglavlja odgovora (`location`, `retry-after`) ne provjerava se prema ugovoru.
- Cijeli broj iznad `Number.MAX_SAFE_INTEGER` gubi preciznost već u `JSON.parse`, prije provjere sheme.

## Pokretanje

```bash
cd src/client
pnpm install --ignore-workspace --frozen-lockfile --ignore-scripts   # bez tokena
pnpm run typecheck
pnpm run test
```

## Što još nije ovdje

`logout-request` i `session-marks` iz Ductusa već su ovdje (`auth.logout.post`, DAN-752), a ostali moduli stižu zadacima faze 3 kako server dodaje rute u ugovor. Izravni `fetch` za njih se ne prenosi. Port `ProvenancePort` još ima samo lažni `createFakeProvenance`; stvarni adapter još nije napravljen (ruta SRV-1221).
