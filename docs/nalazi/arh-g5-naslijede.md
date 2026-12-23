# Naslijeđeni ekrani u `src/components` i `src/app` (ARH-G5)

Zadatak ARH-G5, plan ARHITEKTURA-ULOGA (ductura/.github#232), faza 7. Baza: `origin/main` @ `cd705568c` (22. 12. 2026.). Popisi B i C napravljeni su na `4269ed8f3`.

## Ishod

- Skupina A (44 datoteke) obrisana je na grani `claude/arh-g5-mrtvo-1`. Nijedan ekran, ruta ni alat ih nije uvozio; uvozili su ih samo njihovi testovi.
- Skupine B (105) i C (143) ostaju. Čekaju kraj rada na uređivaču i zamjenu e2e testova; popis je dolje.
- Sve obrisano vraća se iz `cd705568c`: `git checkout cd705568c -- <putanja>`.

Brisanje ima preko 400 redaka jer se modul i njegov test uklanjaju zajedno. Izmjene uz brisanje samo skraćuju popise: `src/components/tsconfig.json`, `catalog/src/coverage.test.ts`, `src/components/vitest.nezaporteno.json`, `src/client/no-direct-api.baseline.json` i dva neiskorištena pravila u `StudentWorkspace.module.css`.

## Obrisani testovi i današnja zamjena

Putanje obrisanih testova su pod `src/components/`, a zamjena pod `packages/app/src/host/`, osim gdje piše drukčije. Oznaka **+** znači da je pokrivenost dodana na ovoj grani, prije brisanja.

„Nije se pokretao” znači da je datoteka bila na popisu `src/components/vitest.nezaporteno.json`, pa ju ovaj repozitorij nikad nije izvršio.

| Obrisani test | Što je čuvao | Što to čuva danas |
|---|---|---|
| `admin/teacher-role-action.test.ts` | mrežna greška i preusmjeravanje su „nepoznato” i ne šalju se ponovno; neispravan id ne šalje ništa; samo točan 200 je uspjeh | `institution/reads.test.ts` **+** |
| `admin/TeacherRoles.test.ts`, `admin/teacher-roles-view.test.ts`, `admin/teacher-roles-flow.test.ts`, `admin/teacher-roles-copy.test.ts` | popis nastavnika, potvrda dodjele i oduzimanja uloge, ishodi i njihovi tekstovi; dijalog se ne zatvara tipkom Esc dok zahtjev traje | `institution/UsersPanel.dialog.dom.test.ts` **+** |
| `admin/teacher-roles-type.test.ts` (nije se pokretao) | veličine slova u `TeacherRoles.module.css` jednake referenci u Ductusu | ništa, vidi „Čega više nema” |
| `admin/InstitutionOverview.test.ts`, `admin/institution-access.test.ts` | pregled ustanove, pristup po ulozi, stanja bez sesije i bez podataka | `institution/OverviewPanel.dom.test.ts` **+**; naziv ustanove u ljusci `institution-loading.test.ts`, `InstitutionLoading.dom.test.ts` |
| `admin/InstitutionCourses.test.ts`, `admin/institution-courses-view.test.ts` | popis kolegija po godini, prazna i nedostupna stanja | `institution/CoursesPanel.list.dom.test.ts` **+**, `institution/CoursesPanel.dom.test.ts`, `institution/reads.test.ts` |
| `admin/FacultyRules.test.ts` (nije se pokretao) | zadnja verzija na snazi i datum po Zagrebu, verzije od najnovije, stanje bez pravila | `admin/institution-config/rules.dom.test.ts` **+** |
| `student/enroll-code.test.ts` | šalje se samo normalizirani kod, neispravan se ne šalje, poruka za svaki ishod, bez izmišljenog čekanja nakon 429 | `student/enrol/enroll.test.ts`, `student/enrol/enrol.test.ts` |
| `student/open-assignment.test.ts` | nakon upisa otvara se zadatak s najbližim rokom, ništa ako su svi prošli, stanja čitanja | `student/enrol/course-read.test.ts`, `student/enrol/enrol.test.ts`, `student/courses/model.test.ts` |
| `student/student-home-read.test.ts` (nije se pokretao) | bez sesije nema kolegija; nedostupno nije isto što i odjavljen | `student/courses/read.test.ts`, `student/courses/model.test.ts`, `student/read/works.test.ts` |
| `student/student-workspace-view.test.ts` | filtri samo sužavaju popis, godine od najnovije, stanje rada, prazno, nedostupno i bez sesije | `student/read/works.test.ts`, `student/courses/WorksPage.dom.test.ts`, `student/courses/WorksPage.defaults.dom.test.ts`, `student/courses/model.test.ts`; `src/components/student/radovi/works.test.ts` (ostaje) |
| `student/obavijest/notice-read-mark.test.ts` | otvaranje obavijesti bilježi čitanje | suprotno ponašanje: `student/notice/NoticePage.dom.test.ts` **+**, vidi „Čega više nema” |
| `student/receipt/ReceiptRecord.test.tsx` | sadržaj potvrde o predaji | `student/submission/receipt/model.test.ts`, `student/submission/receipt/ReceiptScreen.nf3.test.ts` **+** |
| `student/receipt/receipt-pdf.test.ts` | preuzimanje PDF-a potvrde i njegove greške | `student/submission/receipt/pdf.test.ts`, `student/submission/receipt/ReceiptScreen.nf3.test.ts` **+** |
| `teacher/enrollment-code-create.test.ts` | izrada koda, rok, neispravan id i odgovor, izgubljen odgovor | `teacher/assignment-card/code-state.test.ts` **+**, `teacher/assignment-card/AssignmentCards.dom.test.ts` **+**; `src/components/teacher/kolegiji/course-codes.test.ts` (ostaje) |
| `teacher/work-accommodations-read.test.ts` | jedan upit u bazu za sve parove, u zapisniku samo SQLSTATE | prikaz prilagodbe: `teacher/n17/accommodation.dom.test.ts`, `teacher/overview.port.test.ts`; upita više nema |

Provjere zabranjenih izraza koje su bile u ovim testovima za današnje tekstove radi `scripts/forbidden-terms/ui-text.test.ts`.

## Čega više nema u proizvodu

| Ponašanje | Dokaz |
|---|---|
| Veličine slova iz `TeacherRoles.module.css` | datoteku je uvozio samo obrisani `TeacherRoles.tsx`; ekran `institution/UsersPanel` slaže se od `@ductura/ui`, a tipografiju vodi Design Studio |
| Tekst „Naziv ustanove nije upisan” u pregledu | ostao je samo u rječnicima (`src/lib/i18n/messages.hr.ts`, `locales/hr.ts`); naziv prikazuje ljuska |
| Pravila fakulteta samo za čitanje, kartica po vrsti rada | ekran pravila objavljuje nove verzije, a vrsta rada bira se u izborniku |
| Bilježenje čitanja pri otvaranju obavijesti | namjerno, P-9: komentar u `student/notice/NoticePage.tsx` („opening the notice sends nothing”) |
| Zaseban tekst „potvrda nije pronađena” za PDF | sve greške preuzimanja namjerno imaju jednu poruku (PR-12, komentar u `student/submission/receipt/pdf.ts`) |
| Nastavnik u istom koraku stvara kolegij pa kod (5 slučajeva) | kolegij stvara administrator, `institution/new-course.ts` |
| Izravno čitanje baze iz ekrana | klijent čita samo `/api/v1` |

## Nastavak: grana `claude/arh-g5-mrtvo-2`

Drugi pregled (22. 12. 2026.), na vrhu `claude/arh-g5-mrtvo-1`, tražio je i mrtvi kod izvan `src/components/{admin,student,teacher}`. Obrisano je 9 datoteka koje ne uvozi nijedan ekran, ruta ni alat, nego samo njihovi testovi:

- `src/components/support/`: `ProblemReport.tsx`, `ProblemReport.module.css`, `problem-report-client.ts` i njihova dva testa. Obrazac „Prijavi problem” u proizvodu je `packages/app/src/host/ProblemReportHelp.tsx`, na modelu `problem-report*.ts` koji ostaje.
- `src/client/notifications.ts` i test. Obavijesti čita `packages/app/src/host/shell/notifications`.
- `src/domain/text/find-literal.ts` i test. Traženje u tekstu radi `packages/editor-core/src/document/text/find-literal.ts`.

Sve se vraća iz `7d3ef8c95e0e01871fc801625a626f5c28c68f7f`: `git checkout 7d3ef8c95e0e01871fc801625a626f5c28c68f7f -- <putanja>`.

| Obrisani test | Što je čuvao | Što to čuva danas |
|---|---|---|
| `src/components/support/problem-report-dialog.test.ts` (nije se pokretao) | dijalog ima ime, kategorije s prvom odabranom, oznaku i brojač opisa, popis što se šalje; tekstovi neuspjeha; broj prijave; ulaz u ljusci za svakog prijavljenog | `packages/app/src/host/ProblemReportHelp.dom.test.ts` **+**; `src/components/support/problem-report-form.test.ts`, `problem-report-view.test.ts` |
| `src/components/support/problem-report-client.test.ts` (nije se pokretao) | razredi opisa, točno tijelo zahtjeva, ruta bez identifikatora, preglednik, ishod po statusu, jedan zahtjev po slanju | `src/components/support/problem-report.test.ts`, `problem-report-view.test.ts`, `problem-report-send.test.ts`, `src/client/problem-report-wire.test.ts`; dvostruki pritisak i predložak rute na ekranu `packages/app/src/host/ProblemReportHelp.dom.test.ts` **+** |
| `src/client/notifications.test.ts` | čitanje obavijesti, oznaka pročitanog, ishodi 401, 404 i 503, neispravan id se ne šalje | `packages/app/src/host/shell/notifications/inbox.test.ts` |
| `src/domain/text/find-literal.test.ts` | doslovna pretraga, pomaci u UTF-16, surogatni parovi | `packages/editor-core/src/document/text/find-literal.test.ts` (isti slučajevi i novi) |

Ponašanje obrisanog koda kojeg u proizvodu nema (ni prije ove grane, jer stari dijalog nitko nije uvozio):

| Ponašanje | Dokaz |
|---|---|
| Rok slanja prijave problema i prekid zahtjeva | `src/client/api.ts` ima samo rok odjave (`LOGOUT_FOLLOW_TIMEOUT_MS`); bez odgovora obrazac čeka preglednik |
| Provjera sesije neposredno prije slanja i brisanje opisa kad je istekla | novi obrazac šalje, a na 401 kaže da je sesija istekla i zadržava opis; to čuva `ProblemReportHelp.dom.test.ts` **+** |
| Cijela stranica obavijesti odbijena zbog jedne nepoznate vrste | namjerno drukčije, PD-9: nepoznata se preskače, ostale ostaju (`inbox.test.ts`) |

Nije obrisano iako nema uvoza iz proizvoda, jer traži odluku:

| Kod | Zašto ostaje |
|---|---|
| `src/components/landing/flowSteps.ts` | koriste ga `src/lib/i18n/landing.test.ts` i `scripts/forbidden-terms/ui-text.test.ts` |
| `src/client/portable-record.ts` | pripada zadatku ARH-G6 |
| `src/platform/**` | priprema za uređaje (DAN-754), još nije spojena |
| `src/domain/projection/process-summary.ts` | sažetak procesa; nije utvrđeno hoće li ga trebati nastavnički ekran |
| `src/components/outline/**`, uređivač i `teacher/n06/**` | rad na uređivaču traje |
| `src/_cekanje/**` | namjerno odloženo |
| `packages/app/src/host/`: `student/{conversations,portable-record,statistical-analysis}`, `student/qual-*`, `teacher/{rubric-history,similarity-categories}`, `shared/actions` | nove mogućnosti koje još nisu spojene na ekran, a ne naslijeđe |

## Skupina B: ide zajedno s naslijeđenom aplikacijom `src/app`

Uvjet: e2e testovi `editor-val6`, `editor-val7`, `predaja-val3` i `nastavnik-val5` dobiju jednakovrijednu zamjenu na `/aplikacija/`. Danas pokreću naslijeđenu aplikaciju.

Četiri testa iz skupine C uvoze datoteke iz B i tada se moraju prilagoditi: `student/radovi/works.test.ts`, `teacher/AssignmentOverview.test.ts`, `teacher/fast-path.test.ts`, `teacher/deadline-extensions/DeadlineExtensions.test.ts`.

Uz brisanje se mijenjaju i mjesta koja spominju `src/app`: `package.json` (`next:dev`, `next:build`), korijenski `next.config.ts` i `tsconfig.json`, `src/middleware.ts`, `knip.json`, `scripts/crta-lint/iznimke.json`.

Putanje bez `src/` na početku su pod `src/components/`.

- `src/app/api/[...path]/`: route.ts
- `src/app/api/v1/[...path]/`: route.ts
- `src/app/`: error.tsx, favicon.ico, global-error.tsx, layout.tsx, not-found.tsx, package.json, page.tsx, prosemirror.css, tsconfig.json, vitest.config.ts
- `src/app/fonts/`: InstrumentSans-latin-ext.woff2, InstrumentSans-latin.woff2, JetBrainsMono-latin-ext.woff2, JetBrainsMono-latin.woff2, Newsreader-latin-ext.woff2, Newsreader-latin.woff2, OFL-InstrumentSans.txt, OFL-JetBrainsMono.txt, OFL-Newsreader.txt, SOURCE.md, fonts.css, index.ts
- `src/app/kako-radi/`: page.tsx
- `src/app/nastavnik/brz-put/`: loading.tsx, page.module.css, page.tsx
- `src/app/nastavnik/kolegiji/[courseId]/studenti/`: page.tsx
- `src/app/nastavnik/kolegiji/`: page.tsx
- `src/app/nastavnik/`: layout.tsx, page.module.css, page.tsx
- `src/app/nastavnik/mentorstva/`: page.tsx
- `src/app/nastavnik/rad/[id]/konzultacije/`: page.tsx
- `src/app/nastavnik/rad/[id]/`: page.tsx
- `src/app/nastavnik/rad/[id]/predaja/`: page.tsx, teacher-receipt.test.tsx, teacher-receipt.ts
- `src/app/nastavnik/zadatak/[assignmentId]/merlin/`: page.tsx
- `src/app/nastavnik/zadatak/[assignmentId]/produljenje/`: page.tsx
- `src/app/nastavnik/zadatak/novi/`: page.tsx
- `src/app/nastavnik/zbirni/`: page.tsx
- `src/app/prijava/`: page.tsx
- `src/app/provjera/`: code.test.ts, page.test.tsx, page.tsx, verify-receipt.test.ts
- `src/app/rad/[assignmentId]/dnevnik-pristupa/`: loading.tsx, page.tsx
- `src/app/rad/[assignmentId]/`: loading.tsx, page.tsx
- `src/app/rad/[assignmentId]/predaja/izjava/`: page.tsx
- `src/app/rad/[assignmentId]/predaja/`: page.tsx
- `src/app/rad/[assignmentId]/predaja/potvrda/`: page.tsx
- `src/app/rad/[assignmentId]/predaja/pregled/`: page.tsx
- `src/app/rad/[assignmentId]/predaja/slanje/`: page.tsx
- `src/app/stanje/`: page.tsx
- `src/app/ui-pregled/`: UiPreview.tsx, page.dev.tsx
- `src/app/upis/kolegij/[courseId]/`: page.tsx
- `src/app/upis/`: loading.tsx, page.tsx
- `src/app/ustanova/kolegiji/`: NewCourseForm.tsx, new-course.test.ts, new-course.ts, page.module.css, page.tsx
- `src/app/zadaci/`: error.tsx, loading.tsx, page.tsx
- `src/app/zadaci/kolegiji/`: page.tsx
- `src/app/zadaci/radovi/`: loading.tsx, page.tsx
- `admin/`: not-found-title.test.ts
- `student/`: StudentWorkspace.module.css
- `student/radovi/`: MyWorks.tsx
- `student/upis/`: Enroll.module.css, EnrollForm.tsx, course-read.test.ts, course-read.ts, enroll.test.ts, enroll.ts
- `teacher/`: FastPath.module.css, FastPath.tsx, README.md
- `teacher/consultation-records/`: ConsultationDetail.tsx, ConsultationRecords.tsx, NewConsultation.tsx, consultation-records.module.css, consultation-records.test.ts, format.ts
- `teacher/deadline-extensions/`: DeadlineExtensions.module.css, DeadlineExtensions.tsx
- `teacher/fast-path/`: controls.module.css
- `teacher/kolegiji/`: CourseCodes.tsx, copy.test.ts
- `teacher/merlin-export/`: MerlinExport.module.css, MerlinExport.test.tsx, MerlinExport.tsx, links.ts
- `teacher/shell/`: TeacherShell.tsx, TeacherShellFrame.tsx, teacher-shell.test.ts, teacher-shell.ts

## Skupina C: ostaje dok ju netko koristi

Ove datoteke uvoze ili čitaju novi host (`packages/app/src/host/{teacher,student,editor,shell,nastavnik}`, `packages/app/app/(host)/student`), `src/components/index.ts`, `src/components/editor/*`, `src/client/student-notice.ts`, `src/lib/i18n/demo-*.hr.ts`, `catalog/src/entries.tsx`, `src/_cekanje/**` ili e2e. Brišu se tek kad se ti uvozi presele i završi rad na uređivaču.

- `src/app/`: globals.css
- `student/`: AccessLogView.tsx, AssignmentNotice.module.css, AssignmentNotice.tsx, EmptyHome.module.css, EmptyHome.tsx, MyAssignments.module.css, MyAssignments.read.test.ts, MyAssignments.tsx, NoticeCourse.tsx, StudentHome.module.css, StudentHome.test.ts, StudentHome.tsx, Submission.test.ts, Submission.tsx, SubmissionView.test.tsx, SubmissionView.tsx, TeacherViewSheet.module.css, TeacherViewSheet.tsx, WorkDocumentProvider.tsx, access-log-days.test.ts, access-log-days.ts, access-log-read.test.ts, access-log-read.ts, access-log-view.test.ts, assignment-notice-copy.test.ts, assignment-notice-read.test.ts, assignment-notice-read.ts, course-motif.ts, mentored-assignments.test.ts, mentored-assignments.ts, my-assignments-read.test.ts, my-assignments-read.ts, notice-course.test.ts, notice-course.ts, notice-gate.property.test.ts, notice-gate.test.ts, notice-gate.ts, notice-window.test.ts, notice-window.ts, sheet-title.test.ts, sheet-title.ts, stable-mark.test.ts, stable-mark.ts, teacher-view.test.ts, teacher-view.ts, work-context-read.test.ts, work-context-read.ts, work-document-plan.test.ts, work-document-plan.ts
- `student/fixtures/`: student.assignments.get.json
- `student/motivi/`: city.webp, folio.webp, research.webp
- `student/obavijest/`: notice-fingerprint.test.ts, notice-fingerprint.ts
- `student/radovi/`: works-read.ts, works-view.ts, works.test.ts
- `teacher/`: AssignmentOverview.module.css, AssignmentOverview.test.ts, AssignmentOverview.tsx, AssignmentVersionForm.module.css, AssignmentVersionForm.tsx, CourseStudents.tsx, LiveText.test.ts, LiveText.tsx, LiveWorkFrame.test.ts, LiveWorkFrame.tsx, LiveWorkView.module.css, LiveWorkView.test.ts, LiveWorkView.tsx, MentoredWorks.module.css, MentoredWorks.test.ts, MentoredWorks.tsx, MentorshipRequests.test.ts, MentorshipRequests.tsx, RecordLimits.tsx, SummaryCard.test.ts, SummaryCard.tsx, TeacherComments.tsx, TeacherCourses.module.css, TeacherCourses.test.ts, TeacherCourses.tsx, TeacherSetup.module.css, TeacherSetup.tsx, WorkLanguageCard.test.ts, WorkLanguageCard.tsx, WorkLanguageExceptionCard.module.css, WorkLanguageExceptionCard.test.ts, WorkLanguageExceptionCard.tsx, assignment-create.test.ts, assignment-create.ts, assignment-overview-choice.ts, assignment-version-read.test.ts, assignment-version-read.ts, assignment-version.test.ts, assignment-version.ts, comment-place.test.ts, comment-place.ts, course-create.test.ts, course-create.ts, existing-course.test.ts, existing-course.ts, fast-path.test.ts, fast-path.ts, index.ts, links.ts, live-age.test.ts, live-age.ts, mentored-works-read.ts, mentored-works-view.ts, purpose-reasons.test.ts, purpose-reasons.ts, selection.test.ts, selection.ts, teacher-access.test.ts, teacher-access.ts, teacher-courses-read.ts, work-language-exception-read.test.ts, work-language-exception-read.ts, work-language.test.ts, work-language.ts
- `teacher/TeacherSetup/`: assignment-mutations.ts
- `teacher/comments/`: consultation.module.css, consultation.test.ts, consultation.ts, messages.hr.ts
- `teacher/consultation-records/`: messages.hr.ts
- `teacher/deadline-extensions/`: DeadlineExtensions.test.ts
- `teacher/fast-path/`: messages.hr.ts, read.test.ts, read.ts
- `teacher/kolegiji/`: CourseCodes.module.css, course-codes.test.ts, course-codes.ts
- `teacher/mentored-students/`: MentoredStudents.tsx, messages.hr.ts
- `teacher/merlin-export/`: queued-read.ts
- `teacher/revision/`: ReturnForRevisionDialog.tsx, messages.hr.ts, return-for-revision.test.ts, return-for-revision.ts
