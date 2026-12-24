# Naslijeđeni ekrani u `src/components` i `src/app` (ARH-G5)

Zadatak ARH-G5, plan ARHITEKTURA-ULOGA (ductura/.github#232), faza 7. Baza: `origin/main` @ `cd705568c` (22. 12. 2026.). Popisi B i C napravljeni su na `4269ed8f3`.

## Ishod

- Skupina A (44 datoteke) obrisana je na grani `claude/arh-g5-mrtvo-1`. Nijedan ekran, ruta ni alat ih nije uvozio; uvozili su ih samo njihovi testovi.
- Skupine B (105) i C (143) ostaju. Čekaju kraj rada na uređivaču i zamjenu e2e testova; popis je dolje. Veći dio skupine B obrisan je 24. 12. na grani `claude/arh-g5-stara-aplikacija`, a ostatak na grani `claude/arh-g5-stari-zaslon-rada`.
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
| `src/_cekanje/**` | tada odloženo; obrisano na grani `claude/arh-g5-stari-zaslon-rada`, vidi „Mapa `src/_cekanje`” |
| `packages/app/src/host/`: `student/{conversations,portable-record,statistical-analysis}`, `student/qual-*`, `teacher/{rubric-history,similarity-categories}`, `shared/actions` | nove mogućnosti koje još nisu spojene na ekran, a ne naslijeđe |

## Nastavak: grana `claude/arh-g5-stara-aplikacija`

Treći pregled (24. 12. 2026.), na `origin/main` @ `eacfb50ddb6b26253f9cf29390c248de52fbdc71`. Obrisani su stari nastavnički i ustanovni ekrani, upis, prijava, provjera potvrde, predaja, dnevnik pristupa i moji radovi u `src/app`, zajedno s komponentama koje su samo oni koristili. Od stare aplikacije ostaje samo ono što pokreću `editor-val6` i `editor-val7`: popis zadataka, stranica rada, okvir, stranice pogrešaka, fontovi i API prosljeđivanje.

Sve se vraća iz `eacfb50ddb6b26253f9cf29390c248de52fbdc71`: `git checkout eacfb50ddb6b26253f9cf29390c248de52fbdc71 -- <putanja>`.

Nova aplikacija ne ovisi o obrisanom: ima svoju rutu `packages/app/app/api/v1/[...path]/route.ts` i ništa ne uvozi iz `src/app`. Korijenski `next.config.ts`, `tsconfig.json`, `src/middleware.ts`, `next:dev` i `next:build` nisu mijenjani jer ih traži preostali dio. U njemu su poveznice na `/prijava` i `/upis` sada bez odredišta; ta se aplikacija ne objavljuje.

### E2e testovi u korijenskom `e2e/`

Od 18 testova staru su aplikaciju pokretala četiri, i to samo uz `DUCTURA_STOG=1`, dakle ne u CI-ju. Putanje zamjena su pod `packages/app/e2e/`. Nove provjere idu nad lažnim odgovorima poslužitelja; pravi stog pokrivaju `e2e/sistem/*.sistem.ts`, koji se pokreću odvojeno.

| Test | Što je čuvao | Što to čuva danas |
|---|---|---|
| `predaja-val3` (obrisan) | svih pet koraka predaje, izjava, čekanje, potvrda, ponovno otvaranje, greške, axe | `student-predaja-cijeli-tok.spec.ts`, `student-nf3-izjava-napomena-verzija.spec.ts`, `student-nuzno-predaja-potvrda.spec.ts`, `student-nuzno-predaja-ishodi.spec.ts`, `student-submission.spec.ts` |
| `nastavnik-val5`, dio na stogu (obrisan) | popis studenata i filtar grupe | `teacher-kolegij-nf4.spec.ts`, `teacher-grupa.spec.ts`; `src/host/teacher/n04/CourseStudents.group.dom.test.ts` **+** |
| | potvrda s gumbom za otisak, bez ispisa otiska; put s rada na predaju | `teacher-pregled-mentorstvo-dnevnik.spec.ts`, `teacher-work.spec.ts` |
| | zbirni pregled: poredak, stanja, kašnjenje | `teacher-pregled-mentorstvo-dnevnik.spec.ts`, `teacher-kolegij-nf4.spec.ts` |
| | zahtjev za mentorstvo: jedno odobrenje, jedan upis; nepoznat ishod | `teacher-pregled-mentorstvo-dnevnik.spec.ts` |
| | dnevnik pristupa i nečitljiv dnevnik; studentova potvrda | `teacher-pregled-mentorstvo-dnevnik.spec.ts`, `student-nuzno-predaja-potvrda.spec.ts` |
| `nastavnik-val5`, dio s oglednim podacima | zajedničke komponente uz axe | ostaje i radi u CI-ju |
| `editor-val6`, `editor-val7` | uređivač | obrisani, zamjene su dolje |

Jedna razlika: stari je test na istom stogu provjeravao da se nastavnikovo otvaranje rada pojavi u studentovu dnevniku. Novi testovi provjeravaju svaku stranu zasebno, nad lažnim odgovorima.

### Obrisani i preseljeni unit testovi

| Obrisani test | Što je čuvao | Što to čuva danas |
|---|---|---|
| `src/app/nastavnik/rad/[id]/predaja/teacher-receipt.test.tsx` | čitanje potvrde za nastavnika, stanja, zadržana potvrda | `src/client/teacher-work.test.ts` **+**, `teacher-reads.test.ts`, `withheld-receipt.test.ts`; `teacher/n07/model.test.ts`, `ReceiptPanel`, `ReceiptPage.dom` |
| `src/app/ustanova/kolegiji/new-course.test.ts` | izrada kolegija i ishodi | `institution/new-course.test.ts`, `institution/NewCourse.dom.test.ts` |
| `src/app/provjera/page.test.tsx`, slučaj stranice | javna provjera bez prijave | `public/verify/VerifyPage.test.ts` **+** |
| `student/upis/course-read.test.ts`, `enroll.test.ts` | čitanje upisa, normalizacija koda, ishodi | `student/enrol/course-read.test.ts`, `student/enrol/enroll.test.ts` |
| `teacher/merlin-export/MerlinExport.test.tsx` | priprema i slanje u Merlin, CSV, stanja | `src/client/merlin-export.test.ts`; `teacher/merlin/{model,messages,Merlin.dom}.test.ts` i `MerlinPage.dom.test.ts` **+** |
| `teacher/shell/teacher-shell.test.ts` | uloge i označena stavka izbornika | `packages/app/src/routes.test.ts`, `src/components/shell/shell-access.test.ts` |
| `admin/not-found-title.test.ts` (nije se pokretao) | naslov stranice koja ne postoji | `packages/app/src/not-found-title.test.ts` **+** |
| `auth/sign-in-tokens.test.ts` (nije se pokretao) | prijava nema svojih boja; izgled lažne prijave u Ductusu | `signin/sign-in-ground.test.ts` **+**; lažni OIDC nije u ovom repozitoriju |

Preseljeno bez promjene pokrivenosti: `src/app/provjera/{code,verify-receipt}.test.ts` i ostatak `page.test.tsx` u `src/components/public-verification/`, `consultation-records.test.ts` u `src/client/consultation-records.reads.test.ts`.

Iz testova koji ostaju uklonjeni su slučajevi koji su crtali obrisane ekrane: moji radovi (`student/courses/{read,state,model}.test.ts`, `WorksPage.dom.test.ts`), brzi put (`teacher/n05/model.test.ts`, `reader.dom`, `body.dom.test.ts` **+**), produljenje roka (`teacher/n13/model.test.ts` **+**), poveznica „Otvori rad” iz zbirnog pregleda i ploča podrijetla teksta.

### Čega nakon ovoga nema

| Ponašanje | Dokaz |
|---|---|
| Ploča podrijetla teksta na potvrdi i nastavnikovoj predaji | stare stranice prikazivale su izmišljene podatke (`src/client/provenance-fake.ts`). Nova aplikacija ploču ne prikazuje; pravi podaci čekaju SRV-1222 (`docs/nalazi/val19-razlika.md`). Komponenta i njezini testovi ostaju |
| Ručno osvježavanje i oznaka zastarjelog prikaza u brzom putu | `teacher/n05` čita kroz `useTeacherRead`, s ponovnim pokušajem |
| Brzi put bez sesije nudi poveznicu na prijavu, a bez zadatka na „Moje kolegije” | nova aplikacija odmah vodi na prijavu, a zadatak se bira na istom ekranu |
| CSV za Merlin i kad nitko nije predao | `teacher/merlin/Merlin.tsx` tada prikazuje samo „Nema predanih radova” |
| Označena stavka izbornika po početku putanje | svaka ruta navodi svoju stavku u `packages/app/src/routes.ts` |

### Testovi uređivača i njihove zamjene

`editor-val6` i `editor-val7` su obrisani. Zamjene su pod `packages/app/e2e/`.

| Test | Što je čuvao | Što to čuva na `/aplikacija/` |
|---|---|---|
| `editor-val6` | lijevi rasporedi A, B i C na ekranu i nakon osvježavanja, axe | `editor-postavke-rada.spec.ts` **+** |
| `editor-val6` | tema lista neovisna o temi aplikacije, i nakon osvježavanja | `editor-postavke-rada.spec.ts` **+** |
| `editor-val6` | stupci i ladice na 1250, 1050, 760 i 640 px, povratak fokusa, bez vodoravnog pomicanja, axe | `editor-postavke-rada.spec.ts` **+** |
| `editor-val6` | pretraga, prečaci i izbornik teksta: `Esc` vraća fokus u tekst | `editor-postavke-rada.spec.ts` **+**, `podrijetlo-trazi.spec.ts`, `shortcut-list.spec.ts`, `editor-desni-klik.spec.ts` |
| `editor-val7` | stil citiranja i profil Lektina s poslužitelja, i nakon osvježavanja | `editor-postavke-rada.spec.ts` **+** |
| `editor-val7` | oznaka iz naredbe `/provjera` u zapisu na poslužitelju i nakon osvježavanja | `editor-spremanje-osvjezi.spec.ts` **+** |
| `editor-val6` | desni rasporedi A, B i C | `editor-desni-rasporedi.spec.ts` **+** |
| `editor-val6` | način fokusa sklanja obje strane, `Esc` ih vraća | `editor-fokus.spec.ts` **+** |

Zadnja dva reda otkrila su dva kvara u novom uređivaču. Popravljeni su u uređivaču, a ne u testu.

Kvar u desnim rasporedima imao je dva dijela:

1. U kartici Mentor stavka „Prilagodi desni panel” otvara dijalog unutar elementa koji se ne prikazuje. Uzrok su dva mjesta: atribut `hidden` u `host/editor/right/MentorTab.tsx` i pravilo `.mentor-tab__chrome { display: none; }` u `host/editor/right/right-panel.css`. Micanje samo jednoga nije dovoljno. Dijalog se ne vidi, a stranica pod njim ne reagira.
2. Kad se oba pravila maknu, dijalog se nakon promjene rasporeda sam zatvori i fokus se izgubi, jer `RightPanel.tsx` postavke tada crta na drugom mjestu. Lijevi dijalog u istom slučaju ostaje otvoren do „Gotovo”.

Kvar u načinu fokusa: na 1440 px s uključenim fokusom desni panel nestane, a lijevi stupac „Struktura rada” ostaje na ekranu. Pravilo `display: flex` u `host/editor/shell/prototype-look.css:585` nadjačava `display: none` za način fokusa u `src/components/editor/SidePanels.module.css:139`. Komentari u kodu traže da se sklone obje strane.

### Ostalo bez korisnika u proizvodu

- Obrisano, jer su ih uvozili samo njihovi testovi: `src/client/course-holders.ts`, `src/components/how-it-works/access.ts`, `src/components/shell/sign-in-state.ts`.
- Obrisano, jer ih više nitko ne uvozi: `src/app/zadaci/` i, u `src/components/shell/`, `RoleShell.tsx`, `NoRoleCard.tsx` i `ShellSignOut.tsx`.
- `student/AccessLogView.tsx`: ostaje jer ga koristi `nastavnik-val5`.
- `knip.json` ima iznimku za neiskorišteni zadani izvoz u `student/Submission.tsx` i `teacher/LiveWorkView.tsx`. Uvozile su ga obrisane stranice, a te su datoteke u skupini C, koja se na ovoj grani ne dira. Iznimka se briše sa skupinom C.

## Nastavak: grana `claude/arh-g5-stari-zaslon-rada`

Zadnji pregled (24. 12. 2026.), na `origin/main` @ `54297180b2f6717ae109ac0b6c335c9053d824af`. Obrisana je cijela mapa `src/app`, korijenski `next.config.ts`, naredbe `next:dev` i `next:build` te `editor-val6`. Skupine B više nema.

Sve se vraća iz `54297180b2f6717ae109ac0b6c335c9053d824af`: `git checkout 54297180b2f6717ae109ac0b6c335c9053d824af -- <putanja>`.

| Ugašeno mjesto | Današnja zamjena | Test |
| --- | --- | --- |
| `editor-val6`, „2. Rasporedi A/B/C, lokalni odabir i donja ladica C” | postavke desnog panela na `/aplikacija/` | `packages/app/e2e/editor-desni-rasporedi.spec.ts` |
| `editor-val6`, „2. Način fokusa” | način fokusa na `/aplikacija/` | `packages/app/e2e/editor-fokus.spec.ts` |
| `rad/[assignmentId]/page.tsx`, `loading.tsx` | `packages/app/src/host/student/WorkEditorPage.tsx`, učitavanje `InstitutionLoading.tsx` | `packages/app/e2e/editor-postavke-rada.spec.ts`, `editor-spremanje-osvjezi.spec.ts`, `packages/app/src/host/InstitutionLoading.dom.test.ts` |
| `page.tsx` (početna i popis zadataka) | početna studenta u `packages/app/src/host/student/home/` | `packages/app/e2e/student-nf1-pocetna.spec.ts` |
| `layout.tsx`, `shell/ThemeRestore.tsx` | `packages/app/app/layout.tsx` i tema aplikacije (`ductura.theme`) | `packages/app/e2e/a11y/document-title.spec.ts` (naslov, axe), testovi teme u `packages/ui/src/theme/` |
| `shell/theme.test.ts` (nije se pokretao) i `applyKeptTheme` u `shell/theme.ts` | ista funkcija u `packages/ui/src/theme/theme.ts` | `packages/ui/src/theme/theme.test.ts` (isti slučajevi, osim čitanja obrisanih `not-found.tsx` i `ThemeRestore.tsx`) |
| `next.config.ts`, `shell/dev-indicator.test.ts` (nije se pokretao) | `packages/app/next.config.ts` | `packages/app/src/next-config.test.ts` (zaglavlja, bez gumba razvojnih alata i bez `X-Powered-By`) |
| `not-found.tsx` | `packages/app/app/not-found.tsx` | `packages/app/e2e/a11y/document-title.spec.ts` |
| `error.tsx`, `global-error.tsx` | `packages/app/app/error.tsx`, `global-error.tsx` | zaslon pogreške: `src/components/shell/error-screen.test.ts`; same stranice ni prije ni sada nemaju svoj test |
| `api/[...path]/route.ts`, `api/v1/[...path]/route.ts`, `serverApi` i `forwardRequest` u `src/client/server.ts` | `packages/app/app/api/v1/[...path]/route.ts` (`hostForwarder`) | `src/client/server.test.ts` |
| `shell/shell-read.ts`, `shell/shell-access.ts` i test (uloga iz `/me`, 403 kao račun bez uloge) | `readSession` u `src/client`, zaslon bez uloge u `packages/app/src/host/signin/` | `src/client/session.test.ts`, `packages/app/src/host/signin/sign-in-view.test.ts`, `packages/app/src/routes.test.ts` |
| `fonts/` | `packages/ui/src/fonts/` | `packages/ui/src/fonts/dyslexia.test.ts` samo za pismo za disleksiju; ostala pisma nemaju svoj test |
| `globals.css`, `prosemirror.css` | `@ductura/ui` (`tokens.css`) i `packages/app/src/host/editor/shell/ogl-base.css` | `packages/ui/src/tokens/tokens.test.ts` |

`src/middleware.ts` ostaje jer ga koristi izgradnja `packages/app`; čuva ga `scripts/ci/middleware-manifest.mjs`.

### Mapa `src/_cekanje`

Obrisana je cijela mapa (40 datoteka). Bila je izvan gradnje i čekala povratak u `src/app`, kojeg više nema. S njom su obrisani `src/components/home/Home.module.css` i `home-date.ts`, jer ih je koristila samo njezina početna stranica.

Zadnji commit na `main` koji ju sadrži: `git checkout 0d22c6a3600272f0bb319cacca70a0242e8913ad -- src/_cekanje src/components/home`.

Rute u drugom stupcu su pod `/aplikacija`, a njihove stranice u `packages/app/app/(host)`. Testovi bez putanje su u `packages/app/e2e/`.

| Stara stranica | Ruta nove aplikacije | Test |
| --- | --- | --- |
| `/`, prijavljen | početna prema ulozi | `session.spec.ts` |
| `/`, neprijavljen | javna početna | `session.spec.ts` |
| `/`, obavijest o istekloj sesiji | `/prijava?stanje=istekla` | `packages/app/src/host/signin/sign-in-view.test.ts` |
| `/rad`, uz zadatak | `/student/radni-prostor/[assignmentId]` | `editor-spremanje-osvjezi.spec.ts` |
| `/rad`, bez zadatka | `/student/nastavi-pisati`; bez starog slobodnog nacrta, vidi niže | `session.spec.ts`, `packages/app/src/host/student/work/WorkIndex.dom.test.ts` |
| `/rad/[assignmentId]/reprodukcija` | `/student/radni-prostor/[assignmentId]/reprodukcija` | `student-other.spec.ts`, `replay-roles.spec.ts` |
| `/zadatak/[id]` | `/student/zadatak/[id]` | `student-notice.spec.ts` |
| `/nastavnik/zadatak/novi` | ista putanja | `teacher-assignment.spec.ts` |
| `/nastavnik/zadatak/[assignmentId]/uredi` | ista putanja | `teacher-assignment.spec.ts` |
| `/nastavnik/zadatak/[assignmentId]/rad/[documentId]/jezik` | ista putanja | `teacher-assignment.spec.ts` |
| `/nastavnik/rad/[id]/reprodukcija` | ista putanja | `replay-roles.spec.ts`, `teacher-work.spec.ts` |

Svih 28 starih API rukovatelja ima rutu iste putanje i metode pod `/api/v1` na Institution_serveru. Ne vraćaju se.

**Nedostaje, svjesno izostavljeno na ovoj grani** (kod nije zadržan, zadnji commit je gore). Hoće li se koje od ova tri mjesta graditi u novoj aplikaciji, odlučuje korisnik:

| Što je stara stranica imala | Gdje je bilo | Danas |
| --- | --- | --- |
| Pisanje bez zadatka: slobodni nacrt spremljen samo na uređaju | `/rad` bez zadatka | nema zamjene; `/student/nastavi-pisati` upućuje na karticu zadatka |
| Ponuda da se taj raniji nacrt preuzme u rad na zadatku (`EarlierDraft`) | `/rad` uz zadatak | nema zamjene za slobodni nacrt; `RecoveryOffer` nudi samo kopije već započetog rada |
| Napomena uz tekst da je rok prošao i da će predaja biti označena kao zakašnjela | `/rad` uz zadatak | piše u predaji i na obavijesti o zadatku, ne u uređivaču |

Pregled „kako rad vidi nastavnik” (`TeacherViewSheet`) nije na popisu: namjerno ga je zamijenio „Mentor” u gornjoj traci (`editor-mentor-view.spec.ts`).

## Skupina C: ostaje dok ju netko koristi

Ove datoteke uvoze ili čitaju novi host (`packages/app/src/host/{teacher,student,editor,shell,nastavnik}`, `packages/app/app/(host)/student`), `src/components/index.ts`, `src/components/editor/*`, `src/client/student-notice.ts`, `src/lib/i18n/demo-*.hr.ts`, `catalog/src/entries.tsx` ili e2e. Brišu se tek kad se ti uvozi presele i završi rad na uređivaču.

Putanje bez `src/` na početku su pod `src/components/`. Osam datoteka koje je koristila samo mapa `src/_cekanje` obrisano je s njom: `shell/{AppHeader,ShellRail,WorkspaceShell}.tsx`, `shell/shell-session.ts`, `student/TeacherViewSheet.{tsx,module.css}`, `student/WorkDocumentProvider.tsx` i `teacher/TeacherSetup.tsx`.

- `student/`: AccessLogView.tsx, AssignmentNotice.module.css, AssignmentNotice.tsx, EmptyHome.module.css, EmptyHome.tsx, MyAssignments.module.css, MyAssignments.read.test.ts, MyAssignments.tsx, NoticeCourse.tsx, StudentHome.module.css, StudentHome.test.ts, StudentHome.tsx, Submission.test.ts, Submission.tsx, SubmissionView.test.tsx, SubmissionView.tsx, access-log-days.test.ts, access-log-days.ts, access-log-read.test.ts, access-log-read.ts, access-log-view.test.ts, assignment-notice-copy.test.ts, assignment-notice-read.test.ts, assignment-notice-read.ts, course-motif.ts, mentored-assignments.test.ts, mentored-assignments.ts, my-assignments-read.test.ts, my-assignments-read.ts, notice-course.test.ts, notice-course.ts, notice-gate.property.test.ts, notice-gate.test.ts, notice-gate.ts, notice-window.test.ts, notice-window.ts, sheet-title.test.ts, sheet-title.ts, stable-mark.test.ts, stable-mark.ts, teacher-view.test.ts, teacher-view.ts, work-context-read.test.ts, work-context-read.ts, work-document-plan.test.ts, work-document-plan.ts
- `student/fixtures/`: student.assignments.get.json
- `student/motivi/`: city.webp, folio.webp, research.webp
- `student/obavijest/`: notice-fingerprint.test.ts, notice-fingerprint.ts
- `student/radovi/`: works-read.ts, works-view.ts, works.test.ts
- `teacher/`: README.md, AssignmentOverview.module.css, AssignmentOverview.test.ts, AssignmentOverview.tsx, AssignmentVersionForm.module.css, AssignmentVersionForm.tsx, CourseStudents.tsx, LiveText.test.ts, LiveText.tsx, LiveWorkFrame.test.ts, LiveWorkFrame.tsx, LiveWorkView.module.css, LiveWorkView.test.ts, LiveWorkView.tsx, MentoredWorks.module.css, MentoredWorks.test.ts, MentoredWorks.tsx, MentorshipRequests.test.ts, MentorshipRequests.tsx, RecordLimits.tsx, SummaryCard.test.ts, SummaryCard.tsx, TeacherComments.tsx, TeacherCourses.module.css, TeacherCourses.test.ts, TeacherCourses.tsx, TeacherSetup.module.css, WorkLanguageCard.test.ts, WorkLanguageCard.tsx, WorkLanguageExceptionCard.module.css, WorkLanguageExceptionCard.test.ts, WorkLanguageExceptionCard.tsx, assignment-create.test.ts, assignment-create.ts, assignment-overview-choice.ts, assignment-version-read.test.ts, assignment-version-read.ts, assignment-version.test.ts, assignment-version.ts, comment-place.test.ts, comment-place.ts, course-create.test.ts, course-create.ts, existing-course.test.ts, existing-course.ts, fast-path.test.ts, fast-path.ts, index.ts, links.ts, live-age.test.ts, live-age.ts, mentored-works-read.ts, mentored-works-view.ts, purpose-reasons.test.ts, purpose-reasons.ts, selection.test.ts, selection.ts, teacher-access.test.ts, teacher-access.ts, teacher-courses-read.ts, work-language-exception-read.test.ts, work-language-exception-read.ts, work-language.test.ts, work-language.ts
- `teacher/TeacherSetup/`: assignment-mutations.ts
- `teacher/comments/`: consultation.module.css, consultation.test.ts, consultation.ts, messages.hr.ts
- `teacher/consultation-records/`: messages.hr.ts
- `teacher/deadline-extensions/`: DeadlineExtensions.test.ts
- `teacher/fast-path/`: messages.hr.ts, read.test.ts, read.ts
- `teacher/kolegiji/`: CourseCodes.module.css, copy.test.ts, course-codes.test.ts, course-codes.ts
- `teacher/mentored-students/`: MentoredStudents.tsx, messages.hr.ts
- `teacher/merlin-export/`: queued-read.ts
- `teacher/revision/`: ReturnForRevisionDialog.tsx, messages.hr.ts, return-for-revision.test.ts, return-for-revision.ts
