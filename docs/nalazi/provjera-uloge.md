# Provjera s ulogama nakon F4 (QA-ULOGE-NAKON-F4)

Baza: `main` @ `48c0ce543dbc`. Datum: 10. 12. 2026. Način: Playwright (Chromium) nad produkcijskom gradnjom `packages/app` (`next start`), lokalno, uz lažni `/api/v1` iz postojećeg okvira `e2e/a11y/fake-server.ts` (scenarij s izmišljenim osobama i kolegijima). Bez stvarnih podataka, bez naplatnih servisa. Skripta je bila privremena i nije u repou.

## Ograničenja (što ova provjera NIJE)

- Lažni poslužitelj odgovara 404 na sve što nije u njegovu popisu, pa koraci predaje (izjava, pregled, slanje) pokazuju stanje „Pokušaj ponovno”. Pravi tok predaje i ocjenjivanja nije prošao kroz pravi stog (Institution_server i lažni OIDC nisu dizani).
- Čitač zaslona nije korišten. „Uloga 2” je provjera samo tipkovnicom plus axe (WCAG 2.0 do 2.2 A/AA) i imena kontrola; to nije dokaz da je čitač zaslona zadovoljan.
- 200 % je emulirano na dva načina: prikaz 640 × 400 px (zumiranje stranice) i korijenska veličina slova 200 %.
- Uloga 5 (prva predaja) pokrivena je samo prikazom koraka predaje preko lažnog poslužitelja, ne cijelim tokom.
- 404 u konzoli na svakoj stranici dolazi od lažnog poslužitelja (neprikazano čitanje), ne od aplikacije.

## Pokrivenost

| Uloga | Prikaz | Stranice | Rezultat |
| --- | --- | --- | --- |
| 1. Student, jako uvećana slova | 640 × 400 px i slova 200 % | 11 (student 9, nastavnik 2) | Nema vodoravnog klizanja, nema neimenovanih kontrola, axe bez nalaza. Zaglavlje je tijesno, ali upotrebljivo (`provjera-uloge/u1-*.png`). |
| 2. Samo tipkovnica | 1280 × 800 | 18 | Stranice imaju „Preskoči na sadržaj” (osim „Moji zadaci” dok je otvoren vodič prvog posjeta), jedan `h1`, jedan `main`, `lang=hr`, svaka stanica Tab ima vidljiv fokus, axe bez nalaza. Vodič prvog posjeta na „Moji zadaci” drži fokus u sebi („Preskoči”, „Dalje”). |
| 3. Student, 400 px, spora mreža | 400 px, 750 kbit/s, 300 ms | 12 | Nema vodoravnog klizanja, nema malih ciljeva. Vrijeme do upotrebljive stranice 16 do 25 s (nalaz N1). |
| 4. Nastavnik | 1280 × 800 | 9 | Stranice se otvaraju bez grešaka prikaza, jedan `h1`/`main`. Mali ciljevi (nalaz N2). |
| 5. Prvi put predaje | 1280 i 400 px | 4 koraka predaje | Samo prikaz koraka, vidi ograničenja. |

## Nalazi

### N1. Spora mreža: svaka stranica traje 16 s ili više (srednje)

Pri 750 kbit/s i 300 ms RTT upotrebljiva stranica stiže za 16,1 do 17,5 s na svim stranicama, na stranici rada za 24,7 s; `kako-radi` 8,8 s. Gotovo jednako vrijeme na svim rutama upućuje na teški zajednički paket (gzip zbroj svih JS datoteka gradnje je oko 3,2 MB; učitava se samo dio, ali udio nije izmjeren). Za pilot s mobitelima na lošoj mreži to je prvi dojam. Preporuka: izmjeriti što ide u zajednički ulaz (Host, editor, KaTeX, highlight.js, roughjs) i odgoditi što nije na prvoj stranici. Dohvatljivo kroz: `/aplikacija/zadaci` na uskom prikazu.

### N2. Mali ciljevi dodira ispod 24 px (nisko, provjeriti iznimke WCAG 2.5.8)

- `/nastavnik/zbirni`: poveznica „Banka komentara” 114 × 20 px.
- `/nastavnik/zadatak/novi`: dva `input` (potvrdni okviri ili radio) 18 × 18 px. Ako oznaka okvira prima klik, a razmak je dovoljan, iznimka može vrijediti; to treba potvrditi ručno.
Axe to ne prijavljuje (pravilo `target-size` u profilu nije kritično), ali je na uskom prikazu i dodiru mala meta.

### N3. Na stranici rada pri 400 px prikazano „Spremanje na ovom uređaju nije moguće” (za provjeru, bez zaključka)

`/aplikacija/rad/<zadatak>` u mojem okruženju prikazuje grešku „Slajdovi se ne mogu otvoriti uz spremanje. Rad nije promijenjen.” i podnožje „Ovdje se ništa ne sprema.” Ne mogu razlučiti je li to artefakt lažnog poslužitelja ili stvaran kvar. Treba ponoviti na pravom stogu.

## Što je u redu

Nema nalaza axe (WCAG 2.2 A/AA) na 18 stranica (student i nastavnik); fokus je vidljiv na svakoj stanici Tab; nema vodoravnog klizanja pri 640 px ni 400 px; nema kontrola bez imena; naslov kartice postavljen na svakoj stranici.

## Zadaci za red (predloženo)

`red-uredi.mjs` i `red.json` nisu dostupni u oblaku, pa zadaci nisu upisani; orkestrator ih upisuje:

1. `WEB-PERF-ZAJEDNICKI-PAKET`: izmjeriti i smanjiti prvi ulaz (N1).
2. `WEB-A11Y-CILJEVI-24PX`: povećati mete iz N2 (traka W-C, `src/components/teacher`).
3. `QA-ULOGE-PRAVI-STOG`: ponoviti uloge 2 do 5 na pravom stogu s lažnim OIDC-om, uz čitač zaslona (N3 i tok predaje).

Snimke: `docs/nalazi/provjera-uloge/`.
