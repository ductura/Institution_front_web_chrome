# PIL-A11Y-RUCNO: tipkovnica, axe i NVDA (18. 12. 2026.)

Zadatak: PIL-A11Y-RUCNO. Tipkovnica i axe napravljeni su u cijelosti. NVDA prolaz (18. 12., na Danielov zahtjev) pokrio je prijavu i predaju studenta, a editor samo djelomično (žive regije). Na početnoj studenta, u pregledu nastavnika i u administraciji ustanove NVDA je čuo samo naslove prozora i alatnu traku preglednika (vidi „NVDA prolaz”). Ti tokovi ostaju otvoreni za ručnu provjeru čitačem.

## Što je stvarno provjereno, a što nije

| Dio | Stanje |
|---|---|
| NVDA + Chrome | **Djelomično.** NVDA 2026.3.2 (prijenosni, sintetizator „tišina”, zapis govora u log) slušao je dok je skripta tipkovnicom vodila vidljivi Chrome. Prijava i predaja studenta: napravljeno. Editor: samo žive regije. Početna studenta, nastavnik i ustanova: neodlučeno. Prvi pokušaj ranije 18. 12. prekinut je zbog pada SRV-a. |
| Tipkovnica (Tab, Shift+Tab, Enter, razmaknica, Esc) | Napravljeno automatski: Playwright i headless Chromium, samo tipke, bez klikova mišem. Bilježe se fokus nakon svakog Taba, zamke fokusa, dijalozi i žive regije. |
| Stablo pristupačnosti (uloga, naziv, stanje fokusiranog elementa) | Napravljeno kroz CDP (`Accessibility.getPartialAXTree`), dakle ono što bi čitač zaslona dobio, ali bez stvarnog čitača. |
| axe-core (WCAG 2.0/2.1 A i AA) | Napravljeno na 13 zaslona. |
| Kontrast izvan axea, zum 200/400 %, mobilne širine | Nije napravljeno u ovom prolazu. Vidi [wcag-rucno-2611](wcag-rucno-2611.md) za raniju provjeru. |

Stog za tipkovnicu i axe: lokalno, SRV `3d53760`, WEB `6b8fdc4`, Preloader `0a8fd67`. Stog za NVDA: SRV `3d53760`, WEB `b43ba55`. Oba: edge `:8000`, lažni OIDC `:8090` (simulator, samo lokalno). Svi podaci su izmišljeni (demo seed).

## Pokriveni tokovi

| Tok | Koraci (sve tipkovnicom) | Ishod |
|---|---|---|
| Prijava (student, nastavnik, admin) | `/ulaz` → `/aplikacija/prijava` → „Prijava sustavom AAI@EduHr” → odabir računa u simulatoru | PROLAZ |
| Početna studenta | uvodni dijalog (fokus u dijalogu, Tab ostaje u dijalogu, Esc zatvara), hod 70 Tabova i Shift+Tab | PROLAZ uz N2 i N3 |
| Editor | otvaranje rada, vodič „Prvi koraci” (Preskoči vodič), pisanje u „Tekst rada”, spremanje (živa regija „Spremljeno na poslužitelju.”), Ctrl+S, izlaz iz teksta Tabom | PROLAZ uz N3 |
| Predaja | „Predaj rad” (dijalog, zamka u dijalogu ispravna, Esc vraća fokus na okidač), spremanje izjave, kvačica „Potvrđujem izjavu”, potvrda „Predati rad?”, stranica potvrde | PROLAZ uz N1 |
| Pregled nastavnika | Moji kolegiji → brzi put → rad studenta → Komentari → Komentar → polje „Komentar za studenta” → dodavanje (živa regija „Komentar je dodan…”) | PROLAZ uz N2 i N3 |
| Administracija ustanove | `/ustanova/pregled`, `/ustanova/kolegiji`, `/ustanova/zavrsni-radovi` | PROLAZ uz N2 |

**axe:** 0 povreda na svih 13 provjerenih zaslona: prijava ×3, početna studenta, editor, potvrda predaje, Moji kolegiji, brzi put, rad studenta (nastavnik), tri stranice ustanove.

**Zamke fokusa:** nema ih. Svaki hod Tabom kroz stranicu vraća se kroz `body` na početak. U modalnim dijalozima Tab ostaje u dijalogu, kako i treba.

## NVDA prolaz

Način rada: Playwright je tipke slao stranici, a NVDA je pratio fokus sustava i izgovor bilježio u log. Izgovor je zatim po vremenu spojen s koracima. Ograničenje: tipke poslane kroz CDP ne pomiču uvijek fokus sustava. Na početnoj studenta i na zaslonima nastavnika i ustanove fokus je ostao na alatnoj traci preglednika, pa je NVDA izgovorio samo naslov prozora. To nije nalaz o tim zaslonima, nego rupa u provjeri.

Što je NVDA stvarno izgovorio i prolazi:
- **Prijava:** orijentiri s nazivima („Glavno”, „Podnožje”, naslov, glavni sadržaj, informacije o sadržaju), „Preskoči na sadržaj”, prekidači teme sa stanjem („pritisnuto”, „nije pritisnuto”), gumbi na rasklapanje sa stanjem („sklopljeno”).
- **Editor (djelomično):** naslov prozora se izgovara, a fokusirane kontrole editora NVDA nije čuo. Žive regije se izgovaraju bez pomicanja fokusa: „Prvi koraci su u izborniku Prikaz…”, cilj riječi („Na putu za rok: …”) i „Spremljeno na poslužitelju.”
- **Predaja:** „Potvrda izjave je spremljena na poslužitelju…” se izgovara. Stranica potvrde se čita redom: orijentiri „Pregled predanog rada” i „Alati predanog rada”, popis „Koraci predaje” „s 5 stavaka”, uz izgovoren „trenutačni korak 5 Potvrda”, naslov razine 1, odabirni okvir sesije sa stanjem, gumbi i poveznice s nazivima, polje za datoteku s nazivom i stanjem.
- Upozorenje (`role=alert`) se izgovara odmah: „upozorenje | Popis predaja trenutačno nije moguće učitati.”

To upozorenje je otkrilo stvarnu grešku, ali ne grešku pristupačnosti: SRV šalje `teamConfirmedAt: null` uz svaku predaju, a WEB shema to polje nije poznavala. Na `main` zato svaki student vidi popis predaja kao nedostupan. Popravak je u ZEL-WEB-UGOVOR-POVIJEST-TIM (WEB #2359).

Napomena: NVDA javlja „hrvatski (nije podržan)” jer sintetizator „tišina” nema hrvatski glas. To nije nalaz o aplikaciji.

## Nalazi

| ID | Nalaz | WCAG 2.1 | Težina | Gdje |
|---|---|---|---|---|
| N1 | Nakon razmaknice na kvačici „Potvrđujem izjavu” fokus pada na `body`. Korisnik tipkovnice i čitača zaslona gubi mjesto na stranici i mora krenuti od početka. | 2.4.3 Redoslijed fokusa (A) | visoka | predaja, izjava (`packages/app/src/host/student/submission/declaration/**`) |
| N2 | Pretraživačka polja nemaju vidljiv okvir fokusa na samom elementu (ni `outline` ni `box-shadow`): „Traži zadatke” (početna studenta), „Pretraži popis” (Moji kolegiji), „Kolegij, nastavnik ili grupa” (ustanova, kolegiji). Moguće je da okvir crta omotač (`:focus-within`), a heuristika to ne vidi, pa nalaz treba potvrditi okom. | 2.4.7 Vidljiv fokus (AA) | srednja (dok se ne potvrdi) | `packages/app/src/host/shared/Grouped.tsx`, `packages/app/src/host/institution/InstitutionPanels.tsx` |
| N3 | Nakon otvaranja editora, nakon otvaranja rada kod nastavnika i nakon zatvaranja uvodnog dijaloga Escom fokus je na `body`, a ne na naslovu ili glavnom sadržaju. Čitač zaslona ne javlja da je stranica promijenjena. | 2.4.3 Redoslijed fokusa (A) | srednja | editor (`packages/app/src/host/editor/**`), rad kod nastavnika (`packages/app/src/host/teacher/n06/**`), uvodni dijalog početne |
| N5 | NVDA je naslov prijave (`/aplikacija/prijava`) tri puta izgovorio kao „Dobro došli u svojprostor.”, sa spojenim riječima. U kodu razmak postoji (`{p.headingMore} {p.headingAccent}`), pa uzrok nije potvrđen. Moguć je prijelom retka u uskom prozoru, ili način na koji NVDA spaja retke naslova. Treba ručno potvrditi, uz stablo pristupačnosti u DevToolsu. | 1.3.1 Informacije i odnosi (A), ako se potvrdi | napomena (nepotvrđeno) | `packages/app/src/host/signin/SignInScreen.tsx` (`heading`); isti naslov s `<em>` crta i `src/components/auth/SignInScreen.tsx`, pa treba utvrditi koji od njih služi tu stranicu |
| N4 | Uvodni dijalog fokusira naslov „Ovdje su Vaši zadaci” bez vidljivog okvira. Programski fokus na naslovu (`tabindex=-1`) smije biti bez okvira, pa je ovo samo napomena. NVDA prolaz nije potvrdio najavu dijaloga (fokus sustava nije bio na stranici), pa napomena ostaje otvorena. | – | napomena | početna studenta |

Uz to su provjereni i prolaze: „Preskoči na sadržaj” na svim zaslonima, nazivi svih kontrola u hodu (nijedna bez naziva), `lang="hr"`, naslov stranice i orijentiri u editoru (`header`, `nav` ×3, `aside` ×2, `main`, `footer`) te žive regije za spremanje, predaju i dodani komentar.

## Prijedlozi zadataka

| ID | Repo | Linija | Opis | Putanje | Rizik |
|---|---|---|---|---|---|
| A11Y-IZJAVA-FOKUS | WEB | Studentska (-LOGIKA) | N1: fokus ostaje na kvačici izjave nakon potvrde i spremanja. Uz to e2e test tipkovnicom. | `packages/app/src/host/student/submission/declaration/**` | nije kritično |
| A11Y-PRETRAGA-FOKUS | WEB | Design Studio (-IZGLED) | N2: prvo potvrditi okom. Ako okvira nema, dodati vidljiv fokus pretraživačkim poljima iz tokena (`packages/ui`). | `packages/app/src/host/shared/Grouped.tsx`, `packages/app/src/host/institution/InstitutionPanels.tsx`, `packages/ui` | nije kritično, vizual (lokalno) |
| A11Y-FOKUS-NAKON-NAVIGACIJE | WEB | Lab-editor (editor), Nastavnička (rad), Studentska (uvod) | N3: nakon otvaranja zaslona i zatvaranja dijaloga fokus ide na `h1` ili `main`. | `packages/app/src/host/editor/**`, `packages/app/src/host/teacher/n06/**`, početna studenta | nije kritično |

Nalazi iz editora (N3, dio editora) idu Lab-editoru.

## Otvoreno

- **NVDA za početnu studenta (uz N4), kontrole editora, pregled nastavnika i administraciju ustanove:** treba ručni prolaz čovjeka s NVDA-om, jer automatski prolaz tamo nije dobio fokus sustava. Tablice i načini čitanja (tipka H, popis orijentira) nisu provjereni ni na jednom zaslonu.
- Skripta prolaza, sirovi zapis (`zapis.jsonl`) i NVDA log s izgovorom po koracima nalaze se lokalno kod Graditelja i nisu u repou.
