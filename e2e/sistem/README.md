# Sistemski testovi (INT-02, INT-03, INT-04, INT-05 i INT-13)

Od INT-10 (DAN-887) testovi rade nad onim što se isporučuje: izgradnjom `packages/app` (`pnpm build` i `pnpm start` u korijenu ovog repoa, `/aplikacija/` na `:5173`) iza lokalnog edgea Preloadera na `http://localhost:8000` (`/ulaz` = Preloader, `/` = naslovnica, `/api/v1` = Institution_server, `/aplikacija` = `packages/app`). Stari Next u `src/app` se ne poslužuje. Svaki test ulazi kroz `/ulaz` Preloadera, poveznicu na prijavu aplikacije i prijavu preko AAI@EduHr.

Lokalno: u Institution_serveru pokreni `pnpm lokalno --izvor=http://localhost:8000` (INT-01, PostgreSQL, simulator AAI@EduHr na `:8090`, server na `:4000`), u ovom repou `pnpm build && pnpm start`, a u checkoutu Preloadera `pnpm build && pnpm edge` (`DUCTURA_EDGE_API=http://127.0.0.1:4000`, `DUCTURA_EDGE_FRONT=http://127.0.0.1:5173`). Za VS-1.13 stog mora raditi bez nadzornika: `node e2e/sistem/stog-bez-nadzora.mjs <Institution_server> <mapa-dnevnika>` preuzme procese iz `pnpm lokalno` (iste naredbe i okolina), jer nadzornik gasi sve kad jedan proces izađe. Zatim `pnpm exec playwright install chromium` (ako treba) i `pnpm test:sistem`. Ako edge radi na drugom portu, postavi `STOG_EDGE_PORT`.

Ispis sadrži pune Git SHA-ove weba, servera i Preloadera. Checkouti se zadano traže u `../Institution_server` i `../Preloader`; drugačije postavi `STOG_SERVER_DIR` i `STOG_PRELOADER_DIR`.

- INT-02 (VS-1, A05/A06) provjerava tvrdnje VS-1.1 do VS-1.13 iz `docs/plan/VS-1.md`: ulaz kroz Preloader, rečenica prvo na uređaju, „Spremljeno na poslužitelju” tek nakon provjerene potvrde, isti ključ daje jednu reviziju, drugi student nema pristup, a nakon stvarnog ponovnog pokretanja servera (novi PID, `server-proces.ts`) svjež kontekst preglednika dobiva isti `documentId`, reviziju, tekst i neovisno izračunat hash. Vrijednosti zapisuje u `test-results/sistem/vs-1-vrijednosti.json`. Za samostalno pokretanje koristi `pnpm test:sistem vs1-prijava-spremi-osvjezi`.
- INT-03 radi na vlastitom zadatku: `demo-teacher` kroz `/api/v1` izradi izmišljeni kolegij „Izmišljeni seminar INT-03 <vrijeme pokretanja>” sa seminarskim radom (postavke kao zadatak iz seeda) i kod za upis, a `demo-student` se upiše tim kodom i započne rad. Zatim dodaje dva odlomka i pričeka da poslužitelj potvrdi njihovu snimku s oba odlomka. Potvrdi Izjavu i preda pregledanu reviziju. Test uspoređuje SHA-256 snimke i zadnji otisak evidencije sa sadržajem potpisane potvrde te provjerava Ed25519 potpis javnim ključem iz `/api/v1/evidence/open`. Očekuje isti otisak na zaslonu potvrde prije i nakon osvježavanja, istu potvrdu iz API-ja i zaključan rad pri ponovnom otvaranju. Za samostalno pokretanje koristi `pnpm test:sistem zlatni-put-1-student`.
- INT-04 čita spremljenu potvrdu iz INT-03: na popisu studentskih zadataka nađe najnoviji kolegij INT-03 s potvrđenom predajom. Kao `demo-teacher` otvara kolegij i odabire „Brz put”. Uz studenticu vidi „Predano”, otvara točan rad i provjerava da SHA-256 predanog teksta odgovara otisku s potvrde. U radu provjerava učitani „Sažetak procesa”. Komentar uz odlomak šalje i ponovno čita kroz stvarni `/api/v1/comments` iz iste pregledničke sesije. Zatim označi isti odlomak na prikazu rada i kroz obrazac „Novi komentar” u panelu „Komentari i prijedlozi” doda izmišljeni komentar te provjeri da je u niti s oznakom „Vi”. Drugi nastavnik iz iste ustanove u zasebnoj sesiji vidi samo svoj kolegij i nema pristup ciljnoj predaji, njezinu sažetku ni komentarima.
- INT-05 se prijavi kao `demo-admin` i na `/ustanova/kolegiji` izradi izmišljeni kolegij s jedinstvenim nazivom te dodijeli `demo-teacher-2` kao nositelja. Postavi profil Lekta putem `PUT /api/v1/settings/values`, provjeri spremljenu vrijednost i da je dobiva konfiguracija provjera za postojeći studentski zadatak. U zasebnoj AAI@EduHr sesiji nositelj vidi novi kolegij u „Kolegijima”, uz isti ID iz API-ja. Test vraća prethodni profil. Za samostalno pokretanje koristi `pnpm test:sistem zlatni-put-3-ustanova`. Dovoljan je redovni seed. Izmišljeni kolegij ostaje u demo bazi do njezina resetiranja.

- INT-13 (N07, DAN-887) je tok editora iz vala 1 (WEB-16: prihvaćanje WEB-14 i WEB-15), prije `e2e/editor-val1.spec.js` koji se pokretao samo uz `DUCTURA_STOG=1` na starom Nextu. `editor-val1.sistem.ts` ulazi kroz Preloader i piše u isporučenom `packages/app`: pisanje do „Spremljeno na poslužitelju”, osvježavanje, rad bez mreže, blokada druge kartice, svaki gumb statične trake, Poništi i Ponovi te axe na 1250 i 400 px. Prema G3 oznaka „Spremljeno na poslužitelju” vrijedi samo za potvrdu provjerenu u istoj sesiji stranice, pa nakon osvježavanja piše „Spremljeno na uređaju”; da je tekst na poslužitelju, test provjerava svježim kontekstom preglednika bez lokalnog dnevnika. Za samostalno pokretanje koristi `pnpm test:sistem editor-val1`.

- PM2-R10 (F4, A4) `k4-puni-tok.sistem.ts` je puni K-4 tok bez seed rada: nastavnik izrađuje izmišljeni kolegij, zadatak i kod za upis (kroz `/api/v1`), student se upisuje tim kodom na „Upis”, otvara zadatak i piše odlomak do „Spremljeno na poslužitelju”, a student i nastavnik čitaju isti `process-summary` (jednaki odgovori). Samostalno: `pnpm test:sistem k4-puni-tok`. `sistem.yml` je već posao `sistem` u `ci.yml` i u `ci-ok` (retci `needs` i okidač `e2e/sistem/`), pa ovaj test ulazi u obveznu provjeru.

Za INT-04 nakon redovnog seeda učitaj `e2e/sistem/seed-int04.sql` u lokalnu ili CI bazu preko PostgreSQL socketa, istom administratorskom ulogom kao redovni seed. Za zadani Compose stog iz korijena web repoa na Linuxu ili u CI-ju pokreni:

```sh
docker compose -f ../Institution_server/compose.yaml exec -T postgres-main psql -U ductus -d ductus < e2e/sistem/seed-int04.sql
```

Redoslijed datoteka nije bitan (SKP-5). Demo rad iz seeda („Seminarski rad: kućno kompostiranje”) ostaje otvoren: u njega pišu VS-1, INT-13, INT-20 i test naslova, a nitko ga ne predaje. Nepovratnu predaju INT-03 radi na zadatku koji izradi u istom pokretanju (pomoćne funkcije u `svjez-zadatak.ts`, iste koje koristi PM2-R10). Zato se puni prolaz može ponoviti na istoj bazi bez novog seeda; svaki prolaz ostavi po jedan izmišljeni kolegij za INT-03, PM2-R10 i probu dorade do resetiranja baze. Za zaseban INT-04 koristi `pnpm test:sistem zlatni-put-2-mentor` nakon barem jednog INT-03 na istoj bazi.

Predaju nakon roka (M5-24, A08) provjerava `predaja-nakon-roka.sistem.ts`: `pnpm test:sistem predaja-nakon-roka`. Na vlastitom zadatku kojem je rok prošao student piše odlomak s navodom uvezenog izvora. Nastavnik zabrani kasnu predaju dok je potvrda otvorena, pa poslužitelj odbija (`409 not_open`). Student vidi da rad nije predan, zašto i kamo dalje, a nakon osvježavanja tekst i navod su tu. Kad nastavnik ponovno dopusti kasnu predaju, isti rad je predan, a potvrda nosi oznaku „nakon roka”.

Za samostalnu probu dorade pokreni `pnpm test:sistem dorada.sistem.ts` na lokalnom stogu. Test prijavljuje nastavnika i studenta u odvojenim kontekstima. Student dvaput predaje iz uređivača s obveznom izjavom: prvi put je ispuni i potvrdi, a nakon vraćanja i izmjene teksta potvrdi je ponovno. Test prije svake potvrde provjerava da se rad bez nje ne može predati. Između predaja mijenja tekst i na širini 360 px šalje odgovor uz stavku plana. Nastavnik u sučelju komentira odlomak, objavljuje plan, vraća rad, pregledava izmjene i prihvaća stavku. Test provjerava oba otiska, redoslijed pokušaja, važeću potvrdu i isti plan za obje uloge. Prihvaćanje stavke plana i nova predaja rada zasebne su radnje. Za nastavničke kontrole u pregledniku služi `packages/app/e2e/teacher-work.spec.ts`.

Citiranje i bibliografiju do kraja (IDE-F3-WEB-CITIRANJE-E2E) provjerava `citiranje-bibliografija.sistem.ts`: `pnpm test:sistem citiranje-bibliografija`. Na vlastitom zadatku student traži izvor DOI-jem. Na ovom stogu katalog je isključen (poslužitelj bez `SOURCE_LOOKUP_CONTACT`), pa test provjerava poruku da dohvat nije dostupan i izvor unosi ručno. Zatim umeće navod preko „@”, pri čemu bilježenje ne smije stati, a provjerava i da navod čuva poslužitelj (svjež kontekst). Slijede popis u stilu FPZG, uvoz BibTeX zapisa s preskakanjem duplikata i popis u stilu IEEE. IEEE postavlja administrator ustanove kroz `/api/v1/settings/values`, jer administratorske stranice još nemaju polje za stil; test na kraju vraća FPZG. Isti izvor i navod prolaze i na mobitelu (Pixel 7).

Povlačenje i novu predaju (R-96, P-D3) provjerava `povlacenje-nova-predaja.sistem.ts`: `pnpm test:sistem povlacenje-nova-predaja`. Na vlastitom zadatku student preda, povuče, dopiše tekst i preda ponovno. Prva predaja, njezina potvrda i zapis do nje ostaju isti, u povijesti stoje obje, a isti zahtjev poslan dvaput ne stvara drugu predaju ni drugo povlačenje. Paket povučene predaje poslužitelj ne izdaje (404).

Ponovno čitanje nakon prekida predaje (M5-24, A08) provjerava `predaja-ponovno-citanje.sistem.ts`: `pnpm test:sistem predaja-ponovno-citanje`. Veza pada prvo prije nego zahtjev stigne do poslužitelja, zatim nakon što ga poslužitelj zabilježi. Kad se vrati, stranica sama čita stanje: prvi put ponovno nudi predaju, drugi put otvara potvrdu. Rad nosi oznaku `[izvor]`, koju pregled navodi, a predaju ne zaustavlja.

Predaju uz prekid mreže i dvostruki klik (M5-32, A08) provjerava `predaja-prekid.sistem.ts`: zahtjev se gubi prije poslužitelja, zatim se gubi odgovor, ponovljeni zahtjev vraća istu potvrdu, a nepotvrđena novija lokalna verzija ostaje na uređaju i nije u predaji.

INT-04 koristi nastavničke ekrane iz `packages/app`. Komentar provjerava i kroz API i kroz obrazac na prikazu rada.

Izvoz predane verzije (5-M22, A08) provjerava `predaja-izvoz-revizije.sistem.ts`: `pnpm test:sistem predaja-izvoz-revizije`. Na vlastitom zadatku student preda potvrđenu V1 dok V2 stoji samo na uređaju. V2 poslana nakon predaje dobije `409 not_accepting`. Potvrda, prikaz nastavnika, DOCX iz ZIP-a svih predaja i studentov provjerljivi paket nose V1, a tekst V2 nije ni u jednom izvozu.

INT-15 (isti spis, nakon INT-04) ponovno otvara rad, nađe komentar iz obrasca i traži da nit navodi „uz verziju V1”. Taj zadnji korak je označen kao očekivani pad (`test.fail` tek ispred te provjere, pa koraci prije nje moraju proći): ugovor `collaboration.comments.post` (`create` i `list`) ne nosi reviziju komentara. Kad poslužitelj i panel počnu navoditi reviziju, test će javiti neočekivani prolaz i oznaku treba ukloniti.

Za spremanje su potrebni pohrana evidencije i registrirani razvojni ključ za potpis potvrde. Ako commit vrati `503` u fazi `storage` ili `signing`, u pokretaču INT-01 provjeri te ovisnosti. `pnpm stog:zdravlje` provjerava dostupnost servisa i vezu s bazom.

## CI: workflow `Sistem` (INT-08, INT-10)

`ci.yml` poziva `.github/workflows/sistem.yml` kao posao `sistem`. Njegov rezultat ulazi u `ci-ok` kad se posao pokrene. Moguće je i ručno pokretanje kroz `workflow_dispatch`. Na GitHub runneru posao klonira `ductura/Institution_server` i `ductura/Preloader` (javni repoi, bez tajni), diže PostgreSQL (Docker compose), migracije, seed, lažni OIDC i server (`pnpm lokalno --izvor=http://localhost:8000`), gradi i pokreće `packages/app` (`pnpm build` + `pnpm start`), gradi Preloader i pokreće njegov edge na `:8000`, preuzme stog bez nadzornika, učita `seed-int04.sql` i pokreće `pnpm test:sistem` (INT-02 do INT-05 i INT-13). `e2e/vs-run/vs-run.mjs` izrađuje `vs-run.json` (tri puna SHA-a, host, PID servera prije i poslije, svjež kontekst, četiri vrijednosti prije i poslije, ishod VS-1.1 do VS-1.13 i scenarija) i `tablica.md`. Artifact `sistem-1` sadrži njih, a svaki dio (niže) u svoj artifact `sistem-<broj dijela>` sprema dnevnike stoga i Playwright tragove.

### Četiri usporedna dijela (CI-SISTEM-DIJELOVI-WEB)

Posao `sistem` radi kao matrica od četiri dijela od `sistem / sistem (1/4)` do `(4/4)`. Svaki dio ima svoj stroj, svoju bazu i svoj stog, a unutar dijela testovi idu jedan po jedan (`workers: 1`). `ci-ok` traži sva četiri. Pad jednog dijela ne prekida druge.

Koja datoteka radi u kojem dijelu piše samo u `scripts/ci/sistem-dijelovi.mjs`. `sistem.yml` dijelu postavlja `SISTEM_DIO` (npr. `1/4`), a `playwright.sistem.config.ts` po njemu bira datoteke. Bez `SISTEM_DIO` rade sve datoteke, pa se lokalno ništa ne mijenja. Jedan dio lokalno: `SISTEM_DIO=2/4 pnpm test:sistem`.

**Nova datoteka `*.sistem.ts` mora se upisati u popis.** Dok nije u točno jednom dijelu, pada `test/unit/sistem-dijelovi.test.js`, a nijedan dio se ne pokreće.

Procjena prema trajanju testova iz prolaza 52868241105 bez pripreme stoga

| Dio | Testovi (s) | Koraci samo u tom dijelu |
|---|---:|---|
| 1/4 | 237 | Tablica i `vs-run.json` |
| 2/4 | 194 | Canonical server responses |
| 3/4 | 191 | Proračun brzine |
| 4/4 | 199 | — |

U dijelu 2/4 je `reprodukcija-sukob` (R-131). Na novom oglednom radu provjerava zaključavanje druge kartice i sukob nakon rada bez mreže u drugom profilu istog studenta. Nakon studentova odabira verzije s poslužitelja i nastavka pisanja provjerava potvrđene segmente i reprodukciju za obje uloge. Samostalno se pokreće naredbom `pnpm test:sistem reprodukcija-sukob`.

Što mora ostati zajedno:

- `zlatni-put-1-student` i `zlatni-put-2-mentor`, tim redom: INT-04 čita predaju iz INT-03 na istoj bazi. Playwright datoteke jednog dijela pokreće po imenu.
- pet scenarija iz `vs-run.json` (VS-1, INT-03, INT-04, INT-05, INT-13): tablica se gradi iz jednog izvještaja Playwrighta.
- `perf-budzet` i korak „Proračun brzine”.

Ostale datoteke rade na vlastitom zadatku ili samo na podacima iz seeda, a seed i `seed-int04.sql` ima svaki dio.

### Pinovi servera i Preloadera za PR (WEB-SISTEM-PINS)

Za provjeru zahtjeva za spajanje posao `sistem` čita točne verzije poslužitelja i Preloadera iz `e2e/sistem/pins.json`. Tako se usred provjere ne mijenjaju ovisnosti. Nakon spajanja u `main` provjeravaju se aktualne grane `ductura/Institution_server` (`main`) i `ductura/Preloader` (`migracija/nextjs`). Ručno pokretanje koristi iste grane ako nisu zadani `server_ref` i `preloader_ref`. Izričito zadane verzije imaju prednost.

Pin se pomiče u istom PR-u koji treba novi server ili Preloader: u `pins.json` upiši puni SHA commita koji PR treba (već spojenog u granu servera ili Preloadera) i u opisu PR-a navedi zašto. Kad push run na bazi prođe s novijim serverom, pin se smije pomaknuti i zasebnim malim PR-om. Neispravan ili skraćeni SHA ruši korak `pins`.
