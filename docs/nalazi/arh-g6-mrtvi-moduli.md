# Nemontirani moduli u `packages/app/src/host/` (ARH-G6)

Zadatak ARH-G6, plan ARHITEKTURA-ULOGA (ductura/.github#232). Baza: `origin/main` @ `2a9a0d4` (21. 12. 2026.). Plan zadataka pretražen u ductura/.github @ `56dcb87` (`docs/plan/EKRANI-ZADACI.md`, `docs/plan/ULOGE-ZADACI.md`, `docs/pravila/uloge/`, `docs/analize/`) i Ductus @ `fb3095c` (`docs/FEATURES.md`, `STATE.md`, `docs/PROGRAM-RAZRADA.md`).

Ispravak 22. 12. 2026.: uvozi ponovno provjereni na `origin/main` @ `4269ed8`, plan na ductura/.github @ `6ccb132`. Dva od šest modula u međuvremenu se koriste.

## Ishod

Nijedan modul nije obrisan.

- **Koriste se:** `student/statistical-analysis` i `admin/institution-config/user-defaults.ts`. Prvi nalaz da ih nitko ne uvozi više ne vrijedi.
- **Nemaju uvoznika:** `student/qual-search`, `teacher/rubric-history`, `teacher/similarity-categories` i `student/portable-record`. Svaki čeka zadatak iz plana, pa se po nalogu ne briše i ne montira ovdje.

## Dokaz

Pretraga uvoza po `*.ts` i `*.tsx` (`git grep`, isključena vlastita mapa modula):

- `qual-search`, `rubric-history`, `similarity-categories`: nema nijednog uvoza.
- `statistical-analysis`: `host/editor/sheet-stats/report.ts` uvozi `fixed2` iz `number-format.ts` (od `f44100d`, 22. 12.). Ostale datoteke modula (`interpret.ts`, `apa-table.ts`, `saved-analyses.ts`) izvan njega još nitko ne uvozi.
- `portable-record`: pogodci su samo istoimena komponenta `@ductura/ui` (`PortableRecordCard`), klijent `src/client/portable-record.ts` i katalog (`catalog/src/portable-record.tsx`, koji tekstove modula samo ponavlja u komentaru). Mapu `host/student/portable-record` nitko ne uvozi.
- `admin/institution-config/user-defaults.ts`: uvozi ga `DefaultsPage.tsx` (od `a76fa43`, 22. 12.), a nju montira `host/admin/faculty-settings/routes.tsx`.

## Tablica

| Modul | Odluka | Zadatak iz plana | Ruta ili ekran danas | Što fali |
|---|---|---|---|---|
| `student/qual-search` | ostavljen | STE-KOD-1 „Pretraga gradiva po kodu” (EKRANI-ZADACI, val 3); oznaka u zaglavlju modula | `/student/kodiranje` je u `routes.ts` samo kao `pending`; ekran kodiranja ne uvozi nijedan `.tsx` | ekran kodiranja s poljem pretrage koji zove `searchMaterialsByCode` |
| `student/statistical-analysis` | u uporabi (`number-format.ts`), ne dirati | STE-STA-1 „Rečenica tumačenja uz rezultat; APA tablica za umetanje” (EKRANI-ZADACI, val 3) | `/student/statisticka-analiza` postoji, `host/analysis/AnalysisPage.tsx` | prikaz rezultata u `AnalysisPage` ne zove `interpretResult` ni `buildApaTables` |
| `student/portable-record` | ostavljen | M7.10 prenosiv zapis s QR provjerom (D-49; Ductus `docs/PROGRAM-RAZRADA.md`); ductura/.github `docs/plan/IZGLED-FIGMA.md` ga navodi kao „napravljeno, a nigdje uključeno” | potvrda predaje postoji, `src/app/rad/[assignmentId]/predaja/potvrda/page.tsx` | kartica `PortableRecordCard` s `portableRecordLabels` i `fetchRecord` na stranici potvrde |
| `teacher/rubric-history` | ostavljen | RUBRIKA-STATISTIKA-* (ductura/.github `docs/analize/2026-12-18/odluke-1812.md`, faza B, nakon pilota; točka 9 u `slicne-aplikacije-sto-dodati-1812.md`); oznaka RUBRIKA-STATISTIKA-LOGIKA u zaglavlju | analitika rubrike postoji, `/nastavnik/moji-kolegiji/[courseId]/rubrika/[assignmentId]` (NTE-NOV-3) | IZGLED par koji statistiku po kriteriju i zapis promjena rubrike prikazuje na toj stranici |
| `teacher/similarity-categories` | ostavljen | SLICNOST-KATEGORIJE-* (isti `odluke-1812.md`, faza A, prije pilota; točka 3); oznaka SLICNOST-KATEGORIJE-LOGIKA u zaglavlju | nastavnički ekran izvještaja sličnosti po kategorijama ne postoji | ekran (IZGLED par) i poslužiteljski izvor `categorizeSimilarity` |
| `admin/institution-config/user-defaults.ts` | u uporabi, ne dirati | lanac POST-SRV-USTANOVA-ZADANO* (ductura/.github `docs/pravila/uloge/posluzitelj.md`, točka 7); modul sam navodi da broj vlastitih vrijednosti čeka taj zadatak | stranica zadanih vrijednosti, `host/admin/institution-config/DefaultsPage.tsx` | broj korisnika s vlastitom vrijednošću: ugovor ga još nema, pa je `OwnCount` „nedostupno” |

## Tko čeka module bez uvoznika

Provjereno 22. 12.: datoteke svih 19 otvorenih PR-ova, imena svih grana i plan u ductura/.github. Nijedan otvoreni PR ne dira ove mape i nijedna grana po imenu ne pripada njihovim ekranima; sadržaj grana nije pregledan.

| Modul | Logika ušla | Tko ga čeka |
|---|---|---|
| `student/qual-search` | #2529 (vlak #2539) | STE-KOD-1, ekran kodiranja (STD + DS) |
| `teacher/rubric-history` | #2644 (vlak #2648) | izgled za RUBRIKA-STATISTIKA, faza B, nakon pilota |
| `teacher/similarity-categories` | #2582 (vlak #2612) | izgled za SLICNOST-KATEGORIJE, faza A, prije pilota |

Za ekrane zadnja dva modula u planu nema zasebnog zadatka s nositeljem: naveden je samo niz (`-*`). Ako se od ekrana odustane, moduli se mogu obrisati zajedno s testovima; zadnji commit u kojem sigurno postoje je `4269ed8`.

## Napomena

Spis EKRANI-ZADACI i ULOGE-ZADACI nije u Ductusu nego u ductura/.github `docs/plan/`. Ductus `docs/FEATURES.md` i `STATE.md` ne spominju nijedan od ovih modula po imenu ni po funkciji.
