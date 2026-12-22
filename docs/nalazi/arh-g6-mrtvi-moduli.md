# Nemontirani moduli u `packages/app/src/host/` (ARH-G6)

Zadatak ARH-G6, plan ARHITEKTURA-ULOGA (ductura/.github#232). Baza: `origin/main` @ `2a9a0d4` (21. 12. 2026.). Plan zadataka pretražen u ductura/.github @ `56dcb87` (`docs/plan/EKRANI-ZADACI.md`, `docs/plan/ULOGE-ZADACI.md`, `docs/pravila/uloge/`, `docs/analize/`) i Ductus @ `fb3095c` (`docs/FEATURES.md`, `STATE.md`, `docs/PROGRAM-RAZRADA.md`).

## Ishod

Nijedan modul nije obrisan. Svih šest stvarno nitko ne uvozi osim njihovih vlastitih testova, ali svaki ima zadatak u planu. Po nalogu se modul iz plana ne briše i ne montira se u ovom zadatku.

## Dokaz „mrtav”

Pretraga uvoza (`grep -rln` po `*.ts` i `*.tsx`, bez `node_modules`, isključena vlastita mapa modula):

- `qual-search`, `statistical-analysis`, `rubric-history`, `similarity-categories`: nema nijednog uvoza.
- `portable-record`: pogodci su samo istoimena komponenta `@ductura/ui` (`PortableRecordCard`), klijent `src/client/portable-record.ts` i katalog (`catalog/src/portable-record.tsx`, koji tekstove modula samo ponavlja u komentaru). Mapu `host/student/portable-record` nitko ne uvozi.
- `admin/institution-config/user-defaults.ts`: uvozi ga samo `user-defaults.test.ts`.

## Tablica

| Modul | Odluka | Zadatak iz plana | Ruta ili ekran danas | Što fali |
|---|---|---|---|---|
| `student/qual-search` | ostavljen | STE-KOD-1 „Pretraga gradiva po kodu” (EKRANI-ZADACI, val 3); oznaka u zaglavlju modula | `/student/kodiranje` je u `routes.ts` samo kao `pending`; ekran kodiranja ne uvozi nijedan `.tsx` | ekran kodiranja s poljem pretrage koji zove `searchMaterialsByCode` |
| `student/statistical-analysis` | ostavljen | STE-STA-1 „Rečenica tumačenja uz rezultat; APA tablica za umetanje” (EKRANI-ZADACI, val 3) | `/student/statisticka-analiza` postoji, `host/analysis/AnalysisPage.tsx` | prikaz rezultata u `AnalysisPage` ne zove `interpretResult` ni `buildApaTables` |
| `student/portable-record` | ostavljen | M7.10 prenosiv zapis s QR provjerom (D-49; Ductus `docs/PROGRAM-RAZRADA.md`); ductura/.github `docs/plan/IZGLED-FIGMA.md` ga navodi kao „napravljeno, a nigdje uključeno” | potvrda predaje postoji, `src/app/rad/[assignmentId]/predaja/potvrda/page.tsx` | kartica `PortableRecordCard` s `portableRecordLabels` i `fetchRecord` na stranici potvrde |
| `teacher/rubric-history` | ostavljen | RUBRIKA-STATISTIKA-* (ductura/.github `docs/analize/2026-12-18/odluke-1812.md`, faza B, nakon pilota; točka 9 u `slicne-aplikacije-sto-dodati-1812.md`); oznaka RUBRIKA-STATISTIKA-LOGIKA u zaglavlju | analitika rubrike postoji, `/nastavnik/moji-kolegiji/[courseId]/rubrika/[assignmentId]` (NTE-NOV-3) | IZGLED par koji statistiku po kriteriju i zapis promjena rubrike prikazuje na toj stranici |
| `teacher/similarity-categories` | ostavljen | SLICNOST-KATEGORIJE-* (isti `odluke-1812.md`, faza A, prije pilota; točka 3); oznaka SLICNOST-KATEGORIJE-LOGIKA u zaglavlju | nastavnički ekran izvještaja sličnosti po kategorijama ne postoji | ekran (IZGLED par) i poslužiteljski izvor `categorizeSimilarity` |
| `admin/institution-config/user-defaults.ts` | ostavljen | lanac POST-SRV-USTANOVA-ZADANO* (ductura/.github `docs/pravila/uloge/posluzitelj.md`, točka 7); modul sam navodi da broj vlastitih vrijednosti čeka taj zadatak | postavke ustanove postoje (`host/institution/InstitutionPage.tsx` montira `ConfigPage` i `RulesPage`) | odjeljak „zadano za korisnike” na stranici postavki; ugovor još nema broj korisnika s vlastitom vrijednošću |

## Napomena

Spis EKRANI-ZADACI i ULOGE-ZADACI nije u Ductusu nego u ductura/.github `docs/plan/`. Ductus `docs/FEATURES.md` i `STATE.md` ne spominju nijedan od ovih modula po imenu ni po funkciji.
