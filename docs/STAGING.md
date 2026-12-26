# Staging fronta na WEB `main` (DEMO-WEB-MAIN)

Cilj: demo do 10. 12. 2026. radi na stagingu koji gradi ovaj repo (`main`), a ne `migracija/kopija-ductus-front` (780 commita iza). Ovaj dokument je popis za Daniela. Ništa se ovdje ne deploya iz agenta; postavke u Vercelu mijenja Daniel.

## 1. Što je provjereno

Produkcijski build `main` (`f6d3ebf4`) s varijablama staginga: `NODE_ENV=production`, `VERCEL=1` (Vercel ga postavlja sam), `INSTITUTION_SERVER_URL`, `NEXT_PUBLIC_DEMO_URL`, `DUCTURA_EDGE_IP_KEY`. U buildu su korištene samo lažne vrijednosti (`*.invalid`, izmišljeni ključ); prave vrijednosti ostaju u Vercelu. Naredba (iz korijena repoa):

```sh
cd packages/app
NODE_ENV=production VERCEL=1 \
  INSTITUTION_SERVER_URL=https://<staging-server> \
  NEXT_PUBLIC_DEMO_URL=https://<demo> \
  pnpm build
```

Rezultat builda upisan je u opis PR-a (odjeljak „Trag”).

## 2. Postavke projekta u Vercelu

Staging na Vercelu u Cloudflareu ostaje **DNS only** (bez proxyja). Produkcija (Render iza Cloudflarea) opisana je u [DEPLOY.md](DEPLOY.md).

| Postavka | Vrijednost |
| --- | --- |
| Repo | `ductura/Institution_front_web_chrome` |
| Root Directory | `packages/app` |
| Framework preset | Next.js (`vercel.json`: `"framework": "nextjs"`) |
| Install Command | iz `vercel.json`: `pnpm install --frozen-lockfile && pnpm --dir ../../src/client install --ignore-workspace --frozen-lockfile --ignore-scripts` |
| Build Command | `next build` (iz `vercel.json`) |
| Node | 22.18 ili noviji (`engines` u korijenskom `package.json`) |
| Production Branch | `main` |
| Rewrite | `/api/v1/:path*` → `/aplikacija/api/v1/:path*` (`vercel.json`, ruta `app/api/v1/[...path]`) |

Staging je samostalan deploy bez edgea i preloadera (`VERCEL=1`): korijen `/` preusmjerava na `/aplikacija`, a `/api/v1/*` prolazi kroz vlastitu API rutu koja potpisuje adresu klijenta i prosljeđuje je na `INSTITUTION_SERVER_URL`.

### Ručna objava staginga

U `packages/app/vercel.json` postavka `git.deploymentEnabled` ima samo pravilo `"**": false`. Vercel ne pokreće objave iz Git grana. Za objavu iz GitHub Actions slijedi §6.

## 3. Popis varijabli (samo imena)

Pročitano iz koda; tajne nikad u repou.

| Varijabla | Gdje | Kad se čita | Obavezna na stagingu | Napomena |
| --- | --- | --- | --- | --- |
| `INSTITUTION_SERVER_URL` | `packages/app/next.config.ts`, `src/client/server.ts` | build i run | da | Adresa staging servera (Institution_server), bez završne kose crte. Bez nje je zadano `http://127.0.0.1:4000`, pa prijava i API ne rade. |
| `DUCTURA_EDGE_IP_KEY` | `src/client/edge-ip.ts` | run (samo server) | da, tajna | Najmanje 32 bajta; ista vrijednost kao na serveru (SRV-IP-LANAC). Uz dva ključa odvojena zarezom prvi potpisuje (rotacija). Bez ključa se adresa klijenta ne šalje, pa serverska ograničenja vide Vercel, a ne osobu. |
| `NEXT_PUBLIC_DEMO_URL` | `src/host/public/about/AboutPage.tsx` | build | ne | Apsolutni http(s) URL; bez nje gumb „demo” na stranici o aplikaciji nije prikazan. |
| `NEXT_PUBLIC_DUCTUS_ASYNC_COMMIT_PROTOCOL` | `src/host/editor/evidence-protocol.ts` | build | ne | `1` uključuje protokol 2 za spremanje; inače protokol 1. Postaviti samo ako server to podržava. |
| `NEXT_PUBLIC_PRIKAZ_PRIMJER` | `src/host/teacher/n06/timeline-sample.ts` | build | ne | Samo za prikaz primjera vremenske crte; na stagingu ostaviti nepostavljeno osim ako Daniel traži. |
| `VERCEL` | `next.config.ts`, `src/client/*` | build i run | postavlja Vercel (`1`) | Ne postavljati ručno; uključuje samostalni način (preusmjeravanje korijena, API ruta). |
| `DUCTURA_CSP_REPORT_ONLY` | `src/middleware.ts` | build i run | ne | `1` šalje dodatno zaglavlje `Content-Security-Policy-Report-Only` s Trusted Types; samo promatra, ništa ne blokira. Zadano isključeno. |
| `DUCTURA_CSP_REPORT_PATH` | `src/middleware.ts` | build i run | ne | Putanja istog ishodišta (`/api/...`) za izvješća politike samo za promatranje; drugačija vrijednost se zanemaruje. Ostaviti nepostavljeno dok server nema rutu za izvješća. |
| `OIDC_ISSUER` | `src/middleware.ts` | run | da | Izdavatelj pružatelja prijave, ista vrijednost kao na serveru. Njegovo ishodište ulazi u `form-action` politike stranice (CSP). Čita se pri pokretanju, ne pri buildu; na Vercelu izmjena traži novi deploy. Bez nje ili uz neispravnu vrijednost politika ostaje `form-action 'self'`. |
| `NODE_ENV` | Next | build i run | postavlja Next/Vercel | Na produkcijskom buildu nema lažnog OIDC-a ni `/__lazni/*` pravila. |

`src/middleware.ts` je middleware stranica i isporučenog hosta `packages/app` (provjerava ga `scripts/ci/middleware-manifest.mjs`), pa se njegove varijable postavljaju na ovom frontu. Ostale OIDC postavke se ovdje **ne** postavljaju: prijava ide kroz server (`/api/v1/auth/*`), pa su OIDC postavke (`APP_ORIGIN`, `OIDC_POST_LOGOUT_REDIRECT_URI`, klijent) na **serveru**, ne ovdje. Prijava studenata je isključivo AAI@EduHr (D-09); lažni OIDC samo lokalno i u CI-ju, uz jednu iznimku: na stagingu radi zaseban lažni pružatelj (usluga Institution_servera, ne ovaj front) sa samo izmišljenim `demo-*` računima. Tu iznimku od D-09 odobrio je Daniel 26. 11. („staging s pripremljenim računima”, ništa na ductura.org) i potvrdio 7. 12. za demo u Srcu; zapis: [Ductus#2058](https://github.com/danielrisavi77-create/Ductus/issues/2058). Produkcija (ductura.org) ostaje samo AAI@EduHr.

## 4. Što Daniel mora napraviti

1. U Vercelu projekt za `packages/app` (Root Directory) vezati na ovaj repo i `main`.
2. Ostaviti automatsku objavu svih grana isključenu (§2).
3. Upisati varijable iz §3 (Environment: Preview ili Production, ovisno o tome što je „staging”): barem `INSTITUTION_SERVER_URL`, `DUCTURA_EDGE_IP_KEY` i `OIDC_ISSUER`; `NEXT_PUBLIC_*` nakon izmjene traže novi build.
4. Na serveru staginga postaviti `APP_ORIGIN` i povratnu adresu odjave na adresu ovog deploya (korijen `/` vodi na `/aplikacija`), te isti `DUCTURA_EDGE_IP_KEY`.
5. Provjera nakon deploya: `/aplikacija` se otvara, `/` preusmjerava, `/aplikacija/stanje` čita `platform.status.get`, `/aplikacija/prijava` vodi na AAI@EduHr, a sigurnosna zaglavlja iz `next.config.ts` stižu.
6. Smoke nakon deploya (STG-SMOKE): u Actions pokreni **Staging smoke** (samo ručno, `workflow_dispatch`, bez inputa). Adresa staginga dolazi samo iz repo tajne `STAGING_URL` (Settings → Secrets and variables → Actions), pa je GitHub maskira u javnom logu; nema inputa ni repo varijable za nju. Tajnu postavlja Daniel. Vrijednost je samo podrijetlo: `https://` i host, bez putanje i kose crte na kraju; produkcijska domena se odbija. Lozinka ne treba: lažni pružatelj staginga (iznimka od D-09, gore) ima samo izmišljene `demo-*` račune bez lozinke. Smoke provjerava `/api/v1/health` i `/api/v1/ready` kroz WEB, `/aplikacija/stanje` te prijavu i glavne stranice za `demo-student`, `demo-teacher` i `demo-operater`, bez grešaka u konzoli. Svaku demo sesiju na kraju odjavljuje (`POST /api/v1/auth/logout`), i kad test padne. Samo čita: čuvar u pregledniku zaustavlja svaki zahtjev koji piše, osim gumba računa na stranici pružatelja i te odjave, i tada test pada. Dva čitanja nastavnika koja idu kao POST (`assignment-submissions` i `assignment-submissions-v2`) propušta po točnoj putanji. Zaglavljem `x-vercel-skip-toolbar` isključuje Vercelovu alatnu traku, koju CSP aplikacije blokira. Čuvar ne vidi okvire WebSocketa; stranice koje smoke otvara ih danas ne koriste. Izvještaj ne ispisuje adrese (samo `[staging]` i putanju). Ne čuva tragove, snimke ni artefakte. Zaštita deploya u Vercelu mora biti isključena, inače pada već na zaslonu prijave.

## 5. Otvoreno

- Stvarna staging adresa servera i ključ nisu poznati agentu; build je rađen s lažnim vrijednostima.
- Deploy radi Daniel.

## 6. Objava provjerenog `maina`

Objava se pokreće ručno ili, kad je uključena, automatski nakon CI-ja na `mainu`. Dok je staging pauziran, nemoj pokretati objavu.

### Automatska objava

Zadano je **isključena**. Uključuje je repo varijabla `STAGING_AUTO_DEPLOY` s vrijednošću `true` (Settings → Secrets and variables → Actions → Variables), a postavlja je samo onaj kome Daniel to odobri, nakon što su baza, poslužitelj i web prvi put usklađeni ručno. Brisanjem varijable ili drugom vrijednošću opet se isključuje.

- Pokreće se kad CI završi za push na `main`. Objavljuje se samo ako je `ci-ok` uspješan i commit je još vrh `maina`.
- **Prvo poslužitelj, zatim web.** Job **Server version** čita verziju ugovora poslužitelja s kojim je taj commit provjeren (`e2e/sistem/pins.json` → `API_VERSION`) i verziju koju javlja staging (`/api/v1/health` → `apiVersion`). Ako je poslužitelj na stagingu stariji ili se verzija ne može pročitati, web se ne objavljuje, a razlog piše u sažetku pokreta. To je očekivano nakon svakog podizanja verzije u `pins.json`, dok se poslužitelj ne objavi ručno.
- Nakon ručne objave poslužitelja preskočeni web objavljuje se sa sljedećim pushem na `main` ili ručno.

### Ručna objava

1. Pričekaj uspješan `ci-ok` za najnoviji commit na `mainu`.
2. U GitHub Actions odaberi **Deploy staging → Run workflow → main → Run workflow**.
3. Provjeri je li korak **Deploy to staging** uspio. Ako se `main` promijenio, pričekaj nove provjere pa ponovno pokreni postupak za novu verziju.

Ručna objava zbog starije ili nepoznate verzije poslužitelja samo upozorava, jer je to i put za popravak staginga koji ne odgovara.

Workflow `.github/workflows/deploy-staging.yml` radi samo za granu `main`. Provjerava najnoviji rezultat `ci-ok` za odabrani SHA i zaustavlja objavu ako nije uspješan ili se vrh grane promijenio. Testovi su u `test/unit/deploy-staging.test.js`.

- **Kako:** Vercel REST API gradi točno taj commit iz GitHuba (`gitSource`, `ref: main`, `sha`) kao **preview**, nikad produkciju. Kad je build `READY` i Vercel potvrdi isti SHA, host iz `STAGING_URL` usmjerava se na taj deploy (alias), Vercel API potvrđuje da alias pokazuje upravo na njega, a zatim se provjerava `/api/v1/health` (200; health sam ne nosi SHA). Ako je u međuvremenu `main` napredovao, alias se ne mijenja. Deploy koji ne smije ostati (nije preview, build ne završi, izgrađen je drugi commit) otkazuje se, a ako je već izgrađen, briše se, prije nego što job padne.
- **Bez koda repoa uz tajne:** job s tajnama nema checkout ni akcija; izvodi samo svoju skriptu. Log ne ispisuje adrese (maskira host, projekt i deploy).
- **Nikad automatski:** objava poslužitelja, migracije, seed i reset baze (ostaju ručni korak uz Daniela; ovaj repo ih nema) i produkcija. Produkcija ostaje ručna, jedan klik uz Danielovo odobrenje u GitHub Environments, tek kad postoje backup, rollback i nadzor. Workflow za produkciju ne postoji; produkcijska domena (`ductura.org` i poddomene) odbija se i kao `STAGING_URL`.
- `vercel.json` ostaje s `"**": false` za `main`: Vercel sam ne gradi `main` bez vrata `ci-ok`.

Postavke koje postavlja samo onaj kome Daniel to izričito odobri (Settings → Environments):

1. Environment `staging` **obavezno** s „Deployment branches and tags” → „Selected branches and tags” → samo `main`. Bez toga tajne environmenta dobiva i job s bilo koje grane koji navede `environment: staging`. Tajne staviti tek nakon tog ograničenja.
2. Tajne environmenta `staging`: `VERCEL_TOKEN` s najmanjim ovlastima: opseg samo tim kojem pripada projekt staginga, a ako Vercel dopušta ograničenje na projekt, samo projekt staginga; s rokom isteka, nikad osobni token cijelog računa; `VERCEL_ORG_ID` (`team_…` ili ID osobnog računa), `VERCEL_PROJECT_ID` (`prj_…`).
3. Repo tajna `STAGING_URL` već postoji za smoke (§4.6); ista vrijednost, samo podrijetlo `https://host`.
4. U Vercelu: varijable iz §3 u okruženju **Preview** (staging je preview s aliasom), host iz `STAGING_URL` dodan kao domena tima, Vercel GitHub aplikacija ima pristup ovom repou, zaštita deploya isključena za taj host.

Nakon ručne objave po želji ručno pokrenuti **Staging smoke** (§4.6).

## Mobilni pregled grana

Mobile previews na glavnoj grani pokreće se ručno ili prema rasporedu svakih deset minuta. GitHub može odgoditi pokretanje. Za svaki otvoreni PR iz istog repozitorija, uključujući nacrte, uzima se izravno njegova glava. Za main uzima se trenutačni commit. Pregled nije potvrda prolaska CI provjera. Pravila objave na službeni staging ostaju na snazi.

U Vercelu su to zasebni Preview aliasi s oznakama main i pr-BROJ. U zapisu izvođenja provjeri oznaku grane, SHA i ishod. Nakon requested treba pričekati izgradnju i sljedeće pokretanje. Samo updated i current potvrđuju povezivanje s tim commitom. Dok traje izgradnja ili za unavailable adresa može i dalje prikazivati raniju verziju. Nakon zatvaranja PR-a više se ne ažurira. Uklanjanje aliasa je ručno. Ako je izgradnja pala, popravi granu ili ponovi izgradnju u Vercelu.

Prijava na staging vezana je uz jedno ishodište. Povratak s pružatelja prijave na drugi host ne dokazuje da je korisnik otvorio granu. Prije provjere editora provjeri da se nakon prijave zadržava isti host i da API vraća očekivanu sesiju. Ne prenositi kolačiće između hostova.
