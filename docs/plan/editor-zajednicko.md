# Zajednički dijelovi studentskog i nastavničkog editora

ED-ZAJEDNICKO-POPIS (19. 12.). Popis kaže koji kod koriste i studentski editor (Lab-editor) i nastavnički editor (Editor-nastavnik), tko ga smije mijenjati i mora li izgledati isto. Popis je složen iz uvoza u `packages/app/src/host/teacher/**` prema studentskom editoru (`packages/app/src/host/editor/**`, `src/components/editor/**`, `packages/editor-core`).

## Pravila

1. **Izvor istine za izgled i ponašanje je ogledni rad** (`packages/app/public/ogledni-rad/`) za oba editora. Ako obje sesije slijede njega, zajednički dio ostaje isti bez dogovaranja.
2. **Jedan vlasnik po datoteci.** Zajedničku datoteku mijenja samo sesija kojoj je zadatak dodijeljen u `red.json` (polje `linija`).
3. **Prije izmjene zajedničke datoteke javi drugoj editorskoj sesiji** (izravna poruka, trag na #2074): koju datoteku, zašto i što se mijenja za drugu stranu. Kad se promjena vidi i kod druge strane, snimke idu za oba editora.
4. **Logika bez izgleda** (spremanje, evidencija, `editor-core`, izvoz, veza sa SRV-om) ide piscima u oblaku (CLAUDE.md §2). Kad logika i izgled diraju istu datoteku, prvo se spaja logika.
5. **`packages/ui` mijenja samo Design Studio.** Editorske sesije ga koriste, ne kopiraju.
6. **Namjerna razlika** se upisuje u tablicu ispod, s izvorom odluke, da je druga sesija ne vrati.
7. Nova zajednička komponenta ili nova namjerna razlika: dopuni ovaj popis u istom PR-u.

## Zajednički dijelovi

Oznake: **isto** = mora izgledati i ponašati se jednako u oba editora; **namjerno drugačije** = razlika je odluka; **logika** = bez izgleda, oblak.

| Dio | Putanja | Koristi nastavnik u | Vlasnik izgleda | Oznaka |
|---|---|---|---|---|
| Zajedničko zaglavlje i načini rada (WorkspaceHeader, WorkspaceModes) | `src/components/editor/WorkspaceTopBar.tsx` | `host/teacher/n06/LiveShell` | Lab-editor | isto, uz različite ovlasti |
| Ljuska editora (okvir, ploče, traka, papir) | `packages/app/src/host/editor/shell/` (uklj. `prototype-look.css`, `sample-parts.tsx`), `host/editor/paged/`, `src/components/editor/layout-prefs/` (LeftPanel, PrikazMenu) | okvir rada | Lab-editor | isto |
| Okvir dijaloga oglednog stila (OglEmpty, OglInfoBox, OglNote, OglScope) | `src/components/editor/ogl-dialog/` | `host/teacher/comments`, `n06`, `peer-review` | Lab-editor | isto |
| Usporedba predaja i Pregled runde | `src/components/editor/diff/SubmissionComparisonDialogs.tsx` | `teacher/work/RoundButton`, `host/editor/right/MentorCompare` | Editor-nastavnik (ED-DIFF-DIJALOG), javlja Lab-editoru | isto (oba na 400 px kao donji list oglednog rada) |
| Kartica niti komentara | `packages/app/src/host/editor/right/thread/ThreadCard` | `teacher/comments/TeacherCommentsPanel` | Lab-editor | isto |
| Raniji položaj komentara i reprodukcija komentara | `host/editor/comments/EarlierPlace`, `earlier-place`, `CommentReplay` | `teacher/comments` | Lab-editor | isto |
| Prijedlozi zamjene | `src/components/editor/suggestions` | `teacher/comments`, `teacher/revision` | Lab-editor | isto |
| Pregled i provjere rada | `src/components/editor/review/` (checks, view, model), `host/editor/work/review/` | `teacher/work` | Lab-editor | isto |
| Mentor: poruke, faze, stanje rada | `src/components/editor/mentor/` (WorkMessages, StagesCard, WorkMentorSections, ReadOnlyMentor) | `teacher/work`, `components/teacher/LiveWorkFrame` | Lab-editor | isto |
| Ranija verzija teksta | `src/components/editor/EarlierDraft.tsx` | `teacher/changes-since-review`, `teacher/revision` | Lab-editor | isto |
| Doseg editora | `src/components/editor/EditorPage.scope.ts` | `teacher/work` | oblak | logika |
| Konzultacije | `host/editor/work/consult/` | `teacher/n12` | Editor-nastavnik (ED-OGL-18-ZAPISNICI) | isto |
| Literatura (nastavnički pogled) | `host/editor/bibliography/teacher/` | `teacher/work` | Editor-nastavnik | isto, osim namjerne razlike ispod |
| Izvoz u PDF i priprema izvoza | `host/editor/export/` | `teacher/work` | oblak | logika |
| Tablice, slike, formule, prilozi (prikaz) | `host/editor/sheet/SheetGrid`, `readonly/ReadOnlySheetText`, `formula/render`, `attachments`, `src/components/editor/rich/table-image/` | `teacher/work` | Lab-editor | isto |
| Stilovi citiranja | `host/editor/citation-styles/catalog` | `teacher/work` | oblak | logika |
| Jezgra dokumenta (shema, poglavlja, usporedba teksta, evidencija, popisi) | `packages/editor-core/src/**` | više nastavničkih mapa | oblak (zadatak dodijeljen za jezgru) | logika |
| Komponente sučelja (Dialog, Button, Select …) | `packages/ui` | posvuda | Design Studio | isto |

## Samo nastavnički dio (vlasnik Editor-nastavnik)

`packages/app/src/host/teacher/n06/` (okvir StudioFrame i `studio.module.css`), `teacher/revision`, `teacher/changes-since-review`, `teacher/comments` (osim `TeacherCommentsPanel.tsx` dok se ne spoji WEB#2434), dio `teacher/work/pages.tsx` za rutu rada, `components/teacher/LiveWorkFrame`.

`n06/studio.module.css` istog imena postoji i u `teacher/peer-review` i `OverviewPage`; prije izmjene provjeri koji se uvozi.

## Namjerno drugačije

| Što | Razlika | Izvor odluke |
|---|---|---|
| Predan rad | nastavniku izgleda drugačije nego studentu nakon predaje | Daniel 7. 12. |
| Razgovor (talk) | ostaje kartica u ploči, nije dijalog | ED-OGL-20..27, Daniel 19. 12. |
| Reprodukcija verzija | naša stranica sa stvarnim zapisom pisanja, ne interval nad kopijama | ED-OGL-18, otvoreno pitanje 3 |
| Predaja | samo studentski editor; nastavnik ima poveznicu „Potvrda predaje” na zasebnu stranicu | ED-OGL-18 |
| Plan dorade | isti okvir; nastavnik ima kartice komentara koje se mogu uređivati | ED-OGL-18 |

## Nacrt i predana verzija (12A i 12B, 20. 12. 2026.)

Dok se piše, Mentor otvara komentare. Nastavnik čita nacrt u istom okviru i može komentirati bez otvaranja studentske sesije pisanja. Privatni alati nastavnika ostaju dostupni na zahtjev. Povratak iz reprodukcije čuva položaj odlomka.

Studentski pretpregled traži učitanu verziju iz potvrde predaje. Nastavnički pregled predaje traži status predaje, potpisanu potvrdu i prepoznatu predanu verziju. Starija predaja ima vlastitu oznaku verzije. Nakon povratka na doradu ranija potvrda ne pretvara novi nacrt u predaju.

## Početni prikaz (12C)

Bez spremljenog odabira otvara se papir oglednog rada s prijelomima stranica. A4 s fakultetskom naslovnicom i neprekinuti prikaz ostaju dostupni u izborniku Prikaz. Odabir je lokalna postavka preglednika i ne mijenja dokument ni izvoz.

Usporedba u editor-draft-parity.spec.ts mjeri oba nacrta prema istom oglednom radu na 11 širina od 320 do 1440 px. Provjerava se položaj papira i naslova, tipografija, boje, zaglavlje, alati i mobilna navigacija. Nastavnik ima alate za čitanje i komentiranje, a student za pisanje i predaju. Broj redaka naslova i podaci o radu ovise o sadržaju.
