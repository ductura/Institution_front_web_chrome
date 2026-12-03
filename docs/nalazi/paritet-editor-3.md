# Paritet editora 3 (revizija 1. 12. 2026.)

Osvježenje `paritet-editor-2.md` (23. 11.) nad granom `ed/cijeli-editor` (HEAD 2fcea7dc) za ED-CIJELI. „Postoji” znači da je montirano u živom studentskom editoru: `app/(host)/rad/[assignmentId]/page.tsx` → `src/host/student/WorkEditorPage.tsx`. Stari `host/student/work.tsx` je obrisan.

## Zbroj

| Dio | postoji | odstupa | čeka Poslužitelja | nedostaje | zatvoreno (klijent) | odgođeno | regresija | neprovjereno | redaka |
|---|---|---|---|---|---|---|---|---|---|
| A | 59 | 6 | 3 | 2 | 1 | 0 | 0 | 0 | 71 |
| B | 50 | 17 | 7 | 0 | 0 | 0 | 0 | 0 | 74 |
| C | 49 | 1 | 8 | 0 | 6 | 1 | 0 | 0 | 65 |
| D | 51 | 6 | 6 | 0 | 0 | 2 | 0 | 0 | 65 |
| E | 59 | 7 | 3 | 0 | 0 | 0 | 0 | 0 | 69 |
| **Ukupno** | **268** | **37** | **27** | **2** | **7** | **3** | **0** | **0** | **344** |

Brojeno skriptom iz stupca „danas” (treći stupac) svakog retka tablice, po dijelovima; „odstupa (po dizajnu)” i „odstupa (odluka vlasnika …)” broje se kao odstupa. Brojke su prebrojene skriptom nakon 12. kruga (B39, B50, C-24, C-68 i retci mentor-pisca B20, B44, B46, B58, C-16, D43, D49, D53, D69 postoje; testovi tih redaka su zeleni, 13. krug). Nakon 15. kruga: A §1.9 (redak fakulteta) je čeka Poslužitelja, a A §1.12 je postoji (stranica „Kako vidi nastavnik” je stvarna, ShellView.test.ts i teacher-view.test.ts zeleni). U „postoji” su i retci kojima ostaje samo potvrda Poslužitelja da student smije zvati rute (B44, B46, B58, D69) ili fakultetski rok (B20, C-16).

- Regresija: nijedan redak (D28 Proba predaje je riješen).
- Neprovjereno: nijedan redak (r.519, r.524, r.525, r.554 provjereni su prema kodu i prototipu; u 11. krugu r.524 i r.525 su zatvoreni i postoje, B38 postoji, r.519 ostaje odstupa samo zbog razine 4, C-13; B39 postoji).
- Nedostaje: A (§1.3 / §1.12 data-t i data-l, §1.10 .t2add, .t2del, .t2new, #t2gut). r.522 i C-19 su čeka Poslužitelja, r.523 je postoji, r.553 je odstupa (po dizajnu).
- Izvan tablica: D89, nastavnik u alatnoj traci nema Etape ni Poruke.


## Revizija dijela A (paritet-editor-2.md, §1, §2.1, §3.1)

Repo: C:\ductura\wt-editor, HEAD 2fcea7dc (ed/cijeli-editor). Samo čitanje, bez izmjena repoa, bez builda i testova.

Živi ulaz studentskog editora: packages/app/app/(host)/rad/[assignmentId]/page.tsx, zatim WorkEditorPage.tsx (EditorPageWork :173, StudentToolbar :176, PregledGroup :182, ConsultPanel preko MentorMount.tsx). packages/app/src/host/student/work.tsx više ne postoji; stari dokaz u revizijskom dokumentu je zastario.

Napomena: retci §1.5, §1.6, §1.9 (mjere), §1.7 (tokeni), §1.8, §1.9 (tipografija) i §1.10 (gumbi, kartice) koji su bili „postoji” nisu ponovno provjeravani osim onih navedenih u nastavku.

| oznaka retka | staro | danas | dokaz (file:line) | kratko |
|---|---|---|---|---|
| §1.1 index.html (skip link) | odstupa | postoji | src/components/editor/EditorPageWork.tsx:317-321 | Poveznica „Preskoči na tekst rada” je u zaglavlju lista i fokusira editor (cilj main#sadrzaj ostaje u ljusci). |
| §1.2 kostur (#pop, #dlg, #toast, #drawerScrim) | odstupa | odstupa | packages/ui/src/components/Toast.tsx; packages/ui/src/components/drawer/Drawer.tsx | Nativni dialog i ToastRegion umjesto globalnih slojeva (namjerno). |
| §1.2 / §1.5 gumbi Struktura rada i Bočni panel | odstupa | postoji | packages/app/src/host/editor/shell/prototype-look.css:286 (min-width 1251px); src/components/editor/layout-prefs/EditorPanelLayout.tsx:120-133 | Gumb raila skriven iznad 1250 px kao u prototipu. |
| §1.2 / §3.1 marka i crumb | odstupa | postoji | src/components/editor/WorkspaceTopBar.tsx:58-66 | Marka, naslov i pilula s kolegijem, vrstom i rokom odvojenima zarezom. Pilula „prototip” namjerno izostavljena. |
| §1.2 / §3.1 seg Pisanje / Kako vidi nastavnik | nedostaje | postoji | packages/app/src/host/editor/shell/ShellView.tsx:73-85; WorkEditorPage.tsx:157 | Teacher segment je link kad je teacherHref zadan (kad je okvir „puno”). |
| §1.3 alatna traka (osnovni gumbi) | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx; shell/prototype-look.css | Mjere su kao prototip (red 44 px, gumb 32 px, razmak 2 px, radijus 4 px, padding 0 7px); preostaje samo da su ikone mask, ne prototipov SVG. |
| §1.3 / §1.12 data-t, data-l | nedostaje | nedostaje | — | Nema data-t/data-l atributa. |
| §1.4 traka traženja #find | odstupa | postoji | src/components/editor/find/FindRow.tsx:80-102 | Jedan red: traži, zamijeni, opseg, Dalje, Zamijeni, Sve, poruka, ✕. |
| §1.4 / §3.1 gumb Traži u traci | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:477-479 | Gumb Traži postoji u alatnoj traci (ranije nije bio). |
| §1.5 širina raila i panela | nedostaje | postoji | packages/app/src/host/editor/shell/ShellView.tsx:108-117; shell-model.ts:33-39 | Uska/Srednja/Široka u izborniku Raspored, pohrana u localStorage. |
| §1.7 tokeni --p-typed, --p-match, --p-imp | nedostaje | postoji | packages/ui/src/tokens/prototype.css:31-34 | Tokeni definirani. |
| §1.7 konstantni tokeni (--focus-offset) | odstupa | postoji | packages/app/src/host/editor/shell/prototype-look.css:9-11 | Uređivač ima 2 px (`:root[data-editor-look]`); globalni 4 px u globals.css:97 je netaknut. |
| §1.7 ljuska Tamna / Svijetla | odstupa | postoji | packages/app/src/host/editor/toolbar/view-menu.ts (shellItems); StudentToolbar.tsx | Prikaz nudi Tamnu i Svijetlu ljusku (data-theme na html, pamti se u pregledniku) uz temu lista. |
| §1.7 JS tokeni --rail-w, --panel-w, --tz, --pg-* | odstupa | postoji | src/components/editor/layout-prefs/EditorPanelLayout.tsx:109; packages/app/src/host/editor/toolbar/ToolbarBehaviour.tsx:248 | --tz i --pg-* nisu spojeni. |
| §1.9 naslovi i odlomci | odstupa | postoji | packages/app/src/host/editor/shell/prototype-look.css:211-275 | Mjere, razmaci i naslovi kao prototip; debljina je 500, ne 600, jer je Newsreader posluživ samo u 400-500 (src/app/fonts/index.ts). |
| §1.9 naslov lista | odstupa | postoji | packages/app/src/host/editor/shell/prototype-look.css:228-230, 275 | Naslov 29px na širokom listu, 25px na mobitelu. |
| §1.9 citat, popis, p.ghost, p.variant | odstupa | postoji | packages/app/src/host/editor/shell/prototype-look.css:259-268 | p.ghost i p.variant su nacrtani kao u prototipu (editor.css 130, 259-260), za blokove koji ih nose. |
| §1.9 #bib, #toc, #fnlist, #banner | nedostaje | čeka Poslužitelja | packages/app/src/host/editor/bibliography/student/SheetLiterature.tsx:26,40,62 (#bib, #fnlist); EditorPageWork.tsx:92 (sheetBottom); toc/SheetToc.module.css:2-65 (#toc); assistant-match-notice/AssistantMatchNotice.module.css:3 (.banner) | #bib s Literatura h2 i visećom uvlakom, #fnlist (.fnl) i #toc na listu; testovi SheetLiterature.test.ts. Potpis .tkind je nacrtan kao „<vrsta rada>, <ustanova>” (SheetToc.tsx tocCaption; WorkEditorPage.tsx:254; HostValue.institution u context.ts:11; SignedInHost.tsx:145/149), sa zarezom umjesto prototipovog „·”. Odstupa samo redak fakulteta, koji poslužitelj ne izlaže. Banner „Predano” je red predaje (B06). |
| §1.10 točka spremanja .dot | odstupa | odstupa | packages/ui/src/components/save-state.ts:9-18 | 8 stanja umjesto 3 točke. |
| §1.10 stanje poglavlja .sd i trake | nedostaje | postoji | packages/app/src/host/editor/left/ChapterPanel.tsx:106; LeftSectionsHost.tsx:113 | Redak raila ima točku stanja i „za popraviti” (left/ChapterMarks.tsx, LeftPanel.tsx:169) i traku .rbar. |
| §1.10 oznake .cite, .hole, .cmt, .mnote | odstupa | odstupa | packages/app/src/host/editor/marks/MarksHost.tsx; marks/messages.hr.ts:4-10 | Mnote (bilješka mentora) nema. |
| §1.10 savjeti i pravopis | odstupa | postoji | hints/HintsHost.tsx (montiran u WorkEditorPage.tsx:238); hints/hints-model.ts (claim, long, abbr, term, colloq, absolute, first, passive, trans, short); spelling/SpellingHost.tsx | Savjeti pisanja i duge rečenice su montirani; razina „Pomoć u tekstu” je u EditorHelpMenu. |
| §1.10 isticanje .hl i paleta boja | postoji | postoji | packages/app/src/host/editor/insert-blocks/InsertBlocksHost.tsx:79; selection-bubble/SelectionBubbleHost.tsx:124 | ZASTARJELO: MarkerPalette je montiran u traci (Marker) i u mjehuru odabira. |
| §1.10 .t2add, .t2del, .t2new, #t2gut | nedostaje | nedostaje | src/components/editor/diff | Nema ruba lista ni točaka komentara. |
| §1.10 plutajuće (#selBub, #mbar, #tbTip, #cmdk) | odstupa | postoji | packages/ui/src/components/command-palette; src/components/editor/commands/EditorCommands.tsx:72 | Ctrl+K, mjehur odabira (SelectionBubbleHost), opis alata (ToolbarWithBehaviour) i mobilna brza traka (MobileQuickBar) su montirani. |
| §1.11 .rvar i Prilagodi panel | postoji | postoji | src/components/editor/layout-prefs/LeftPanel.tsx:115 | Naslov rasporeda i Prilagodi panel. |
| §1.11 desni panel: opseg, .rpwhere, .pfoot | nedostaje | postoji | packages/app/src/host/editor/right/PregledGroup.tsx:83-84 (.rpwhere); src/components/editor/SidePanels.module.css:145 (.rightFooter) | Opseg, redak „gdje sam” (.rpwhere, test right/rpwhere.test.ts) i podnožje (.pfoot). |
| §1.12 način (#app[data-mode]) | nedostaje | postoji | packages/app/src/host/editor/shell/ShellView.tsx:49-57,81-101; packages/app/src/host/student/work/teacher-view/TeacherViewPage.tsx:120 (mode="teacher", editable={false}); ShellView.test.ts; teacher-view.test.ts | Prekidač je stvaran: „Kako vidi nastavnik” vodi na stranicu `/rad/<zadatak>/nastavnik` (TeacherViewPage, samo za čitanje), a „Pisanje” natrag. Bez rute gumb je onemogućen uz razlog. To je drugi pogled, ne prekidač stanja, što je namjerno. Testovi ShellView.test.ts i teacher-view.test.ts zeleni. |
| §1.12 / §3.1 način Predano (zaključano) | odstupa | postoji | packages/app/src/host/student/submission/SubmittedWork.tsx; submitted-editor.ts; WorkEditorPage.tsx (sheetBody, grana predano) | Pravi editor instance samo za čitanje (editable:false, aria-readonly) s onemogućenom alatnom trakom i brojevima poglavlja (ChapterNumbers, samo prikaz); tekst predane revizije iz `work.version.get`. Ako se dokument ne može parsirati, pada na običan prikaz (submitted-text.ts). Testovi: SubmittedWork.dom.test.ts. |
| §1.12 Samo naslovi (#ed.outline-only) | nedostaje | postoji | packages/app/src/host/editor/shell/ShellView.tsx:70-86 | Gumb u izborniku Raspored, banner i inert editor. |
| §2.1 skip link, ladice, scrim | postoji | postoji | src/components/editor/EditorPageWork.tsx:317-321 | Ladice rade; poveznica je montirana u zaglavlju lista. |
| §2.1 rail, redak poglavlja (strelica, točka, napomena, ⋯) | odstupa | postoji | src/components/editor/layout-prefs/LeftPanel.tsx:146-150, 230 | Redak ima strelicu, točku stanja, napomenu i ⋯. |
| §2.1 traka napretka .rbar | nedostaje | postoji | packages/app/src/host/editor/left/LeftSectionsHost.tsx:113-135 | RowBar u retku raila (layout-prefs/LeftPanel.tsx, barPercent) plus traka po poglavlju u Napretku. |
| §2.1 Sklopi sve / Samo naslovi / Kopiraj sadržaj | nedostaje | postoji | src/components/editor/layout-prefs/LeftPanel.tsx:200-204; packages/app/src/host/editor/toc/TableOfContentsHost.tsx:22,50 | Sklopi/Rasklopi sve postoji; Kopiraj sadržaj i Samo naslovi postoje. |
| §2.1 pomicanje ↑/↓ i Alt+Shift+↑/↓ | nedostaje | postoji | packages/app/src/host/editor/left/ChapterPanel.tsx:158-163; src/components/editor/LocalDocument.tsx:429 | ChapterMove i SentenceMove su u popisu ekstenzija; DraftPanelHost.tsx:306-307 nudi gumbe. |
| §2.1 teza / istraživačko pitanje | nedostaje | postoji | packages/app/src/host/editor/left/ChapterPanel.tsx:36-50; LeftSectionsHost.tsx:185 | „+ Teza…”, uređivanje i prikaz; pohrana na uređaju. |
| §2.1 naslov rada i prazno stanje | odstupa | postoji | packages/app/src/host/editor/left/ChapterPanel.tsx:73 | Prazno stanje postoji; naslov „Započni rad u tri koraka” nije provjeren (StartWorkHost montiran u WorkEditorPage). |
| §2.1 raspored B „Kartice” | odstupa | postoji | src/components/editor/layout-prefs/LeftPanel.tsx (detailsRow, data-row-details); LeftPanel.dom.test.tsx | Detalji ispod aktivnog poglavlja, jednom. |
| §2.1 raspored C „Dvije razine” | odstupa | postoji | src/components/editor/layout-prefs/LeftPanel.tsx:146-150, 230 (cardMeta, RowBar inCard); LeftPanel.dom.test.tsx | Kartica ima riječi i traku; rok kartice nema polja u rutama (čeka Poslužitelja). |
| §2.1 odjeljak Zahtjevi | nedostaje | čeka Poslužitelja | packages/app/src/host/editor/left/LeftSectionsHost.tsx:25-48 | Opseg poglavlja postoji; pravila fakulteta nema u studentskim rutama, tekst „nisu dostupna” je pošten. |
| §2.1 Prikazi i fusnote (n) | odgođeno | postoji | packages/app/src/host/editor/left/LeftSectionsHost.tsx:53-71 | Naslov nosi broj tablica, slika i fusnota (LeftPanel.tsx:201). |
| §2.1 odjeljak Odloženo (n) | nedostaje | postoji | packages/app/src/host/editor/left/LeftSectionsHost.tsx:73-100; packages/app/src/host/editor/left/messages.hr.ts:67 | Odloži, vrati, obriši; pohrana na uređaju. |
| §2.1 odjeljak Napredak | nedostaje | postoji | packages/app/src/host/editor/left/LeftSectionsHost.tsx:113-145 | Izvori sada broje izvore rada iz dokumenta (LeftSectionsHost.tsx Progress); „nedostupno” samo za rad bez popisa izvora. Rok se crta kad ga zadatak ima. |
| §2.1 Rokovi i Nit rada | odgođeno | čeka Poslužitelja | packages/app/src/host/editor/left/LeftSectionsHost.tsx:147-215 | Rok predaje čita se iz zadatka kad postoji; rok dorade i fakultetski rokovi nemaju polja u rutama. Nit rada: pitanje i hipoteze postoje. |
| §2.1 podnožje .rfoot | nedostaje | zatvoreno (klijent) | packages/app/src/host/editor/left/LeftSectionsHost.tsx:78 (RailFooter, data-rail-foot, sticky u prototype-look.css); left/rail-footer.dom.test.ts | Stalno podnožje (riječi od-do, rok) je gumb kao .rfoot i otvara odjeljak Napredak. |
| §2.1 ploča poglavlja (⋯, .rsheet) | nedostaje | postoji | src/components/editor/layout-prefs/LeftPanel.tsx (RowBar, ⋯, ChapterMarks, fold); left/ChapterPanel.tsx; assist/ChapterHelp.tsx | Redak poglavlja ima kvačicu, broj, naslov, „za popraviti”, točku stanja, ⋯ i traku .rbar; Cilj, Svrha, Plan i savjeti su u ChapterPanel/ChapterHelp. Ponovna provjera u pregledniku nije bila moguća (spremanje rada lokalno ne radi). |
| §2.1 izbornik poglavlja „Više radnji ⋯” | nedostaje | postoji | packages/app/src/host/editor/left/ChapterPanel.tsx:121-135, 173-174 | Pitaj mentora i Prikaži samo ovo poglavlje su spojeni; onemogućeni samo kad editor nije aktivan (disabled={!live}). |
| §2.1 dijalog Prilagodi panel (lijevi) | odstupa | postoji | src/components/editor/layout-prefs/PanelSettings.tsx; preferences.ts:7-16 | Raspored, „Isti raspored” i Na mobitelu. |
| §2.1 dijalog lijevi: U retku, Gustoća, Potpoglavlja, Donji dijelovi | nedostaje | postoji | src/components/editor/layout-prefs/PanelSettings.tsx:89-90; preferences.ts:7-16 (ROW_PARTS, LEFT_PARTS) | Sve četiri postavke postoje. |
| §2.1 pohrana postavki panela | odstupa | postoji | src/components/editor/layout-prefs/preferences.ts:7-18, 119-129 | ROW_PARTS, LEFT_PARTS, RIGHT_GROUPS, redoslijed i skrivanje skupina. |
| §2.1 uloge u ro načinu | odstupa | odstupa | src/components/editor/layout-prefs/EditorPanelLayout.tsx; WorkEditorPage.tsx:184-203 | Nema zajedničkog ro konteksta u panelu; svaka sekcija dobiva zasebnu zastavicu submitted/readOnly pa je ro pojedinačno, ne kroz raspored. |
| §2.1 desni panel A „Kartice” (5 skupina + ⚙) | odstupa | postoji | src/components/editor/layout-prefs/RightPanel.tsx:3,13 (TabCount, brojači .cnt) | Brojači .cnt; ✕ je u ladici na uskim širinama (packages/ui Drawer.tsx:87), kao u prototipu. |
| §2.1 desni panel B „Uz tekst” | odstupa | postoji | src/components/editor/layout-prefs/RightPanel.tsx:109-122; panel-counts.ts (freshAlertLabel); panel-counts.test.ts | Redak obavijesti ima i „novo” (množine 1, 3, 5, 21). |
| §2.1 desni panel C „Ikone uz rub” | postoji | postoji | src/components/editor/layout-prefs/RightPanel.tsx:88-100; src/components/editor/SidePanels.module.css:144-166 | Ikone 66 px, sklapanje, donja ploča 76dvh. |
| §2.1 kartica Izvori | odstupa | postoji | packages/app/src/host/editor/sources-mention/LiteratureList.tsx:76-118 | Opseg Ovo poglavlje / Cijeli rad je spojen (useChapterScope). |
| §2.1 kartica Komentari | odstupa | postoji | packages/app/src/host/editor/comments/CommentsHost.tsx:21,166; chapter-scope.dom.test.ts; walk.dom.test.ts | Filtar po poglavlju, „Još N komentara u drugim poglavljima” (množina kao u prototipu) i obilazak „Riješi redom”. |
| §2.1 kartica Pregled | odgođeno | postoji | packages/app/src/host/editor/right/PregledGroup.tsx:23-60 | Podprikazi Nacrt, Pojmovnik, Provjere i opseg. |
| §2.1 kartica Mentor i predaja | odstupa | postoji | packages/app/src/host/editor/right/MentorMount.tsx; packages/app/src/host/editor/mentor/MentorCard.tsx:21; mentor-mount.test.ts | MentorMount monta MentorCard (student) s ConsultPanel kao dijelom za konzultacije. |
| §2.1 obavijesti stanja panela | postoji | postoji | src/components/editor/SidePanels.tsx:49-52 | Učitavanje, greška, prazno. |
| §2.1 dijalog Prilagodi desni panel | odstupa | postoji | src/components/editor/layout-prefs/PanelSettings.tsx:64-109; preferences.ts:18, 119-129 | Skupine, gustoća, opsezi. |
| §2.1 desni zadano (sakrivanje, gustoća, redoslijed) | nedostaje | postoji | src/components/editor/layout-prefs/PanelSettings.tsx:74-90; preferences.ts:119-129 | Redoslijed i vidljivost skupina se pamte. |
| §2.1 prune.js redak obavijesti „Uz tekst” | nedostaje | postoji | src/components/editor/layout-prefs/RightPanel.tsx:57-61; layout-prefs/context-alerts.ts | Redak obavijesti je prikazan u ChapterContext. |
| §3.1 railToggle iznad 1250 px | postoji | postoji | src/components/editor/layout-prefs/EditorPanelLayout.tsx:58,120-121 | Potvrđeno. |
| §3.1 Tipkovnica Ctrl+Alt+M (komentar) i @ / | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:350,408-420; toolbar-keys.ts:6 | Ctrl+Alt+M ima obradu (StudentToolbar.tsx:408-410); @ i / rade. |
| NOVO §1.2 gumb Popis prečaca i tipka ? | — | postoji | packages/app/src/host/editor/shell/ShellView.tsx:89; packages/app/src/host/editor/shortcuts/EditorShortcutListHost.tsx | Popis prečaca; uloga editable skriva tipke pisanja. |
| NOVO §2.1 odjeljak Povijest dokumenta | — | postoji | packages/app/src/host/editor/left/HistorySection.tsx:16; LeftSectionsHost.tsx:215 | Verzije, usporedba, vraćanje kroz put spremanja. |
| NOVO §3.1 Alt+Shift+↑/↓ pomiče poglavlje | — | postoji | src/components/editor/LocalDocument.tsx:429; packages/editor-core/src/outline/editor.ts:164-165 | Staro navodi LocalDocument.tsx:358; ChapterMove je sad u popisu na 429. |
| NOVO §2.1 Kopiraj sadržaj rada | — | postoji | packages/app/src/host/editor/toc/TableOfContentsHost.tsx:22,50 | Izdvojeno iz zaglavlja raila. |
| NOVO §1.12 Nastavi pisati u bannera | — | postoji | packages/app/src/host/editor/shell/ShellView.tsx:120-123 | Banner s gumbom za povratak. |
| NOVO §1.2 Predaja rada | — | postoji | src/components/editor/WorkspaceTopBar.tsx:84,90,135-138 | Predaja rada premještena u karticu rada na /rad; u zaglavlju nema. (Stari dokaz na :68-86 odnosi se na prebacivač lista.) |
| NOVO §1.2 cilj preskakanja main#sadrzaj | — | postoji | src/components/editor/layout/EditorShell.tsx:53; EditorPanelLayout.dom.test.tsx | Cilj main#sadrzaj i jedna poveznica iz korijenskog rasporeda; dvostruka poveznica ljuske uklonjena. |

## Sažetak

(Brojke ovog odjeljka su iz prvog prolaza; trenutno stanje je u tablici Zbroj na vrhu, brojeno skriptom.)

- postoji: 25
- odstupa: 39
- nedostaje: 7
- regresija: 0
- neprovjereno: 0 (oba retka riješena: odstupa)

Stvarne promjene: skip link nije montiran (nedostaje, nije regresija). Pet provjera „postoji” (§2.1 desni panel C, §2.1 obavijesti stanja, §3.1 railToggle, §1.11 rvar, NOVO Samo naslovi) provjereno je pregledom dokaza, nije pokretano. Nijedna regresija nije nađena.

Ograničenja: Host.tsx:95 citat je zastario (datoteka ima 69 redaka); naslov „Radni prostor” je u packages/app/app/(host)/rad/page.tsx:3. Nisu provjeravani svi retci §1.5–§1.10 koji su ostali „postoji”.

## Revizija dijela B (paritet-editor-2.md, redovi 170–280) na HEAD 2fcea7dc

Metoda: „postoji” = montirano u živom studentskom editoru. Živi lanac: `packages/app/app/(host)/rad/[assignmentId]/page.tsx` → `packages/app/src/host/student/WorkEditorPage.tsx` → `src/components/editor/EditorPageWork.tsx` (WorkEditorPage.tsx:173), `StudentToolbar` (:176), `PregledGroup` preko `PregledHost` (:182), `MentorMount` (:185), `CommentsHost` (:194). `host/student/work.tsx` je obrisan u izmjenama od c491455, pa se citati na njega preslikavaju na `WorkEditorPage.tsx`. Oznaka „neprovjereno” znači da redak nije provjeren u kodu do kraja.

Obuhvat: svi retci dijela B čija je ocjena „Danas” bila „odstupa” ili „nedostaje” (uključujući NOVO B100–B106). Retci „odgođeno” i „postoji” nisu ponovno ocjenjivani, osim pet spot-provjera na dnu.

| oznaka retka | staro | danas | dokaz (file:line) | kratko |
|---|---|---|---|---|
| B02 §2.2 | odstupa | postoji | src/lib/i18n/messages.hr.ts:1605 (statusNoJournal); src/components/editor/StatusBar.tsx:182 | Tekst „ništa se ne sprema” nema izvora u prototipu; živi tekst je statusNoJournal. |
| B03 §2.2 | odstupa | postoji | src/components/editor/StatusBar.tsx:97-101; packages/app/src/host/student/WorkEditorPage.tsx:261 | „≈ str.” sada se dodaje u `scopeParts` (ED-48), a traku renderira WorkEditorPage. |
| B06 §2.2 | odstupa | postoji | packages/app/src/host/student/submission/SubmittedWork.tsx; host/student/submission/submitted-work.messages.hr.ts | Banner „Rad je predan {when}. Tekst je zaključan.” kao u prototipu; traka onemogućena („Samo za čitanje: rad je predan.”). |
| B08 §2.3 | odstupa | postoji | src/lib/i18n/messages.hr.ts:1698 (offlineSaving); locales/hr.ts:1014 | Tekst već sadrži „Slanje na poslužitelj nastavlja se kad se mreža vrati.”; audit je bio zastario. |
| B10 §2.2 | odstupa | postoji | packages/app/src/host/student/WorkEditorPage.tsx:155 | Komentar kaže da „Kako vidi nastavnik” vodi na studentov read-only pogled; `teacherHref` nije provjeren. |
| B12 §2.2 | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:330 | Ljuska (tamna i svijetla) je u Prikazu; Stil citiranja i Pomoć su odvojeni izbornici. |
| B14 §2.2 | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:415-420, 443 | Gumbi Navod i Komentar, Za provjeru (Umetni), Fraze (dijalog `phrases`) sada su u traci. |
| B18 §2.2 | odstupa | postoji | packages/app/src/host/editor/left/ChapterPanel.tsx:107 | Stanje poglavlja je izbornik uz redak; prototip ima isti izbornik, ne čip. Prihvaćeno. |
| B19 §2.2 | odstupa | postoji | packages/editor-core/src/outline/editor.ts:160-166; src/components/editor/LocalDocument.tsx:429 | `ChapterMove` (Alt-Shift-Arrow) je u ekstenzijama živog uređivača. |
| B20 §2.2 | odstupa | postoji | src/client/revision-due.ts; left/LeftSectionsHost.tsx; revision-due.test.ts; left/revision-due-mount.test.ts | Rok dorade se čita s `work.revision-due.get`; rok zadatka kao prije. Fakultetski rok čeka Poslužitelja (vidi B21). |
| B21 §2.3 | odstupa | čeka Poslužitelja | left/messages.hr.ts:84,107 | Rokovi fakulteta: nema studentske rute `institution.faculty-rules`; sučelje piše „nedostupno”. |
| B22 §2.2 | odstupa | postoji | packages/app/src/host/editor/left/ChapterPanel.tsx:7-9,77; left/messages.hr.ts:27,31 | „Pitaj mentora” i „Prikaži samo ovo poglavlje” postoje; „Rok poglavlja” nema polja u rutama (čeka Poslužitelja). |
| B23 §2.3 | nedostaje | postoji | packages/app/src/host/student/WorkEditorPage.tsx:443 (`skeleton` → SkeletonDialog, StudentToolbar.tsx:524); packages/app/src/host/editor/areas/skeleton/messages.hr.ts:3-4 | Izbornik „Kostur rada…” je montiran. Naziv „FPZG” nije provjeren. |
| B24 §2.2 | odstupa | postoji | packages/app/src/host/editor/right/PregledHost.tsx; src/components/editor/layout-prefs/RightPanel.tsx | ED-CIJELI: „Upute” su podprikaz skupine Pregled kao u prototipu (`pre [nacrt, upute]`; `right/UputeGroup.tsx` u `PregledGroup.tsx`), ne zasebna kartica: desni panel ima pet kartica; broj na kartici Pregled je broj stavki koje blokiraju predaju (`panel-counts.ts`). Asistent radi kao prije. Pregled ima početni zaslon „Ima posla / U redu / Za čitanje”, brojače i opseg. Na početnom zaslonu je „Sažetak rada na jednoj stranici” (`right/WorkDigest.tsx`, `digest-model.ts`; ne čita radno pitanje, komentare ni literaturu, a to piše u samom sažetku) i „Promjene od zadnjeg slanja” (isključeno, „nedostupno, čeka Poslužitelja”: ruta usporedbe nacrta s zadnjom poslanom verzijom ne postoji). |
| B26 §2.2 | odstupa | odstupa | src/components/editor/sources/quick-source/QuickSource.tsx:45 (polje identifikatora); host/editor/sources-mention/LiteratureList.tsx:101 | Polja obrasca su kontrakt aplikacije (identifikator, SourceForm), ne prototipov raspored. Zadržano zbog kontrakta. |
| B29 §2.2 | odstupa | postoji | packages/editor-core/src/editor/citation.ts; src/components/editor/citations/CitationPopover.tsx; sources-mention/citation-labels.ts | Čvor ima sourceId, locator i `via` („cit. prema”) s tekstom u tijelu; `rq` i `missing` nisu dio studentskog toka. |
| B30 §2.2 | odstupa | odstupa | src/components/editor/parts/EditorCitationSettings.tsx:18-23; WorkEditorPage.tsx:180 (BibliographyMount) | Dijalog samo čita stil koji propisuje ustanova (bez izbora među stilovima); popis literature je montiran (BibliographyMount), ali ne višestruki stilovi. |
| B33 §2.2 | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:346-348; src/components/editor/triggers/items.ts | /fusnota, /ref, /fraza, /fakultet i /sastavnice rade (SourcesMention commands). |
| B35 §3.2 | nedostaje | postoji | toolbar/StudentToolbar.tsx:384 (alat fraza), 416 (Umetni > Fraza), 506, 606; phrases/PhrasesDialog.tsx; phrases/phrases.ts (skupine kao PHRASES prototipa); `/fraza` | Fraze su dostupne iz Umetni, brzog alata i `/fraza`; „phrase” nije u PENDING_INSERTS jer je živ. Sadržaj skupina jednak prototipu (ED-94). |
| B37 §3.2 | odstupa | postoji | src/components/editor/citations/CitationPopover.tsx:30-60,95-96; citations/messages.hr.ts:25; host/editor/toolbar/messages.hr.ts:30 | Umetanje: izbor izvora + Stranica + Umetni, Enter šalje obrazac. „Ukloni navod” u kontekstnom gumbu; „Otvori Literaturu” u popoveru otvara panel Literatura (requestPanel("sources")). ED-CIJELI. |
| B38 §3.2 | nedostaje | postoji | packages/app/src/host/editor/marks/marks-model.ts (advicePlaces, LEVEL claim/long 3); hints/HintsHost.tsx (adviceRanges, data-hint); marks/MarksHost.tsx | „Sljedeće mjesto ›” postoji. Savjeti „Tvrdnja traži izvor” i „Duga rečenica” crtaju se u tekstu (HintsHost, jednako prototipu editor.css:684) i ulaze u popis „Na ovom mjestu” uz druge oznake; sam savjet zadržava vlastiti popover. |
| B39 §2.2 | nedostaje | postoji | packages/app/src/host/editor/marks/ghost.ts; hints/HintsHost.tsx; sources-mention/citation-labels.ts (jn/jp); citation-labels.test.ts | Duh-tekst i savjeti (vidi B38) su montirani. Navodi koji se dodiruju čitaju se kao jedna zagrada „(Alfa, 2020; Beta, 1973)” kao u prototipu (jn/jp): prvi gubi zatvorenu, drugi otvorenu zagradu i dobiva „; ”. Test: citation-labels.test.ts. |
| B40 §2.2 | odstupa | postoji | packages/app/src/host/editor/marks/ghost.ts:14-20; marks/messages.hr.ts:17 (ghost.start/intro/conclusion/chapter) | Duh-tekst po poglavlju (Uvod, Zaključak, ostalo, prije prvog poglavlja); ghost.ts je u živom lancu (live.txt:162). |
| B41 §2.2 | odstupa | čeka Poslužitelja | src/components/editor/review/checks.ts (structureChecks, documentChecks `str`); ReviewPanel.tsx (wordRange, data-review-waiting); review.test.ts | ED-CIJELI: opseg prema zadatku, sažetak 150–300 riječi, ključne riječi 3–5, uvod/zaključak i poglavlje bez navoda čitaju se iz dokumenta. Opseg po poglavljima i izvori koje rad ne navodi: „Čeka Poslužitelja” u popisu (nema popisa izvora u modelu pregleda). |
| B42 §2.2 | nedostaje | postoji | packages/app/src/host/student/WorkEditorPage.tsx:200 | ED-CIJELI: `NoticeInstructions` i rubrika preseljeni su iz „Prvog retka” u podprikaz Upute grupe Pregled (`WorkEditorPage.tsx`, `review` host sekcija); dijalog „Prije prve rečenice” i dalje pokazuje upute (`instructions` host sekcija). „Promijeni pomoć u tekstu” postoji kao gumb u Uputama i zahtjev `requestHelpView` (`help/help-request.ts`); stavka palete čeka koordinatora. |
| B44 §2.2 | odstupa | postoji | src/components/editor/RevisionPanel.tsx; work/review/ReviewHost.tsx; src/client/submitted-round.ts; review/compare-states.dom.test.ts; src/client/submitted-round.test.ts | Kartica rada, „Pošalji doradu”, „Usporedi s …” i „Pregled runde” čitaju `work.submitted-round.get`, `work.versions.get` i `work.compare.get`, sa stanjima učitavanja, pogreške i „Čeka Poslužitelja.” na 403. Čeka Poslužitelja samo potvrda da student smije zvati te rute. |
| B45 §2.2 | odstupa | postoji | packages/app/src/host/editor/work/review/review-model.ts:47-50 (`LIVE_PORT.send`); ReviewHost.tsx:95-104 | `send` više nije null; gumb i SendRevisionDialog su dostupni. |
| B46 §2.2 | odstupa | postoji | work/review/ReviewHost.tsx; src/client/submitted-round.ts; comments/my-changes.tsx; src/client/submitted-round.test.ts | Broj runde i usporedba čitaju se iz `work.submitted-round.get` (stanja učitavanja, pogreške, 403). Nastavnička strana kao prije. Čeka Poslužitelja samo potvrda da student smije zvati rute. |
| B47 §2.2 | nedostaje | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:412,420; comment-key.ts:26 | Ctrl+Alt+M, gumb Komentar, mjehur, izbornik na desni klik i paleta otvaraju dijalog „Novi komentar”; e2e probe `comment` ispravljen. |
| B49 §2.2 | nedostaje | postoji | packages/app/src/host/editor/comments/CommentsHost.tsx:74-85 (`SuggestionCard viewer="student"`); WorkEditorPage.tsx:194 | Prijedlozi nastavnika s Prihvati/Odbij su u studentovoj kartici Komentari. |
| B50 §2.2 | nedostaje | postoji | packages/app/src/host/editor/marks/MarksHost.tsx (openComment, onClick); comments/comment-focus.dom.test.ts | Klik na sam komentar u tekstu otvara karticu (do 1050 px) ili grupu Komentari s tim komentarom u fokusu, kao prototip (app.js .cmt). Test: comment-focus.dom.test.ts. |
| B51 §2.2 | odstupa | odstupa (odluka vlasnika 13) | packages/app/src/host/editor/mentor/messages.hr.ts:44-50 (abs.title); MentorMount.tsx | MentorCard je montiran (Etape, Sažetak/Summary/ključne riječi, odobrenje predaje, redak „Suglasnost mentora”). Izjava o AI-ju ostaje u dijalogu „Izjava o AI-ju” i u koraku predaje, ne u kartici (odluka vlasnika 13). |
| B52 §2.2 | odstupa | odstupa (odluka vlasnika, B-6) | packages/app/src/host/student/submission/index.tsx; ToolbarCounters.tsx:78 | Predaja je zasebna stranica s pet koraka i potpisanom potvrdom (B-6), izvan editora; ulaz je veza u ToolbarCounters. Front-only razlike zatvorene; ostatak je odluka vlasnika. |
| B53 §2.2 | odstupa | odstupa (po dizajnu) | packages/app/src/host/student/submission/summary/declaration-gate.ts | Vrata samo preuzimaju poslužiteljski izvedena vrata i blokiraju samo nepotvrđenu izjavu (fail-closed, PRODUCT §5 pravilo 11); ostale blokade iz prototipa se ne prikazuju. |
| B54 §2.2 | odstupa | odstupa | packages/app/src/host/student/submission/declaration/messages.hr.ts | Riječ „izvornost” nije ni u jednom studentskom katalogu; dopuštena je samo kao naziv obrasca (nove-funkcije-4), odluka o njoj je otvorena. Nije dodana. |
| B55 §2.2 | odstupa | odstupa | packages/app/src/host/student/submission/receipt/ReceiptScreen.tsx; receipt/model.ts:56-63; submission/index.tsx:293 (StepFrame) | Potvrda prati prototip: kolegij i zadatak (StepFrame), vrijeme (model.ts:56-63), opseg (riječi u given.ts), hash samo za kopiranje (S-08 K1/K2). Ime studenta i naslov rada ruta ne daje; nedostaje polje: prikazno ime studenta na potvrdi ili profilna ruta. Test: receipt/model.test.ts. |
| B56 §2.2 | odstupa | odstupa (po dizajnu) | packages/app/src/host/student/submission/SubmittedWork.tsx; host/student/submission/withdraw/WithdrawSubmission.tsx | Banner isti kao u prototipu; „Vrati u uređivanje” zamijenjeno tokom povlačenja predaje. |
| B57 §2.2 | odstupa | odstupa | src/components/editor/help/notices.hr.ts:19 | Pogled nastavnika nije u studentskom editoru; on je na nastavničkoj stranici rada (`teacher/work/pages.tsx`: Etape, Poruke, Pregled runde), što je namjerno odvojeno. |
| B58 §2.2 | odstupa | postoji | work/review/ReviewHost.tsx; src/client/submitted-round.ts; review/compare-states.dom.test.ts | „Usporedi s …” i „Pregled runde” čitaju `work.versions.get` i `work.compare.get`; 403 daje „Čeka Poslužitelja.”. |
| B60 §2.2 | odstupa | odstupa | rules/RulesHost.tsx; rules-real/assignment-rules-read.ts | Dijalog prima `assignmentId` i čita stvarni raspon riječi i Lekta profil zadatka; profil fakulteta ostaje izmišljen (nema studentske rute). WorkEditorPage treba proslijediti `assignmentId`. |
| B61 §2.2 | odstupa | odstupa | packages/app/src/host/editor/rules/RulesHost.tsx:19,59 | Profil se bira u sučelju. |
| B62 §2.2 | nedostaje | postoji | packages/app/src/host/editor/sources-mention/SourcesMention.tsx (/fakultet) | /fakultet je u izborniku Umetni i među kosom crtom. |
| B63 §2.2 | nedostaje | postoji | packages/app/src/host/editor/sources-mention/SourcesMention.tsx; rules/RulesHost.tsx | /sastavnice otvara tablicu sastavnica iz RulesHost. |
| B64 §2.2 | nedostaje | čeka Poslužitelja | rules/messages.hr.ts:71 | Alati profila (formula, kod, kemija) nisu u studentskoj ruti; sučelje pokazuje samo stvarno pročitano. |
| B70 §3.3 | odgođeno | odstupa | src/components/editor/footnotes/useV3EditorDialogs.tsx:21; StudentToolbar.tsx:344-347 | Montirano, ali samo za radove shema v3. |
| B71 §3.3 | odstupa | postoji | src/components/editor/sources/quick-source/server-lookup.ts; sources-mention/LiteratureList.tsx:50 | Brzi izvor pita `sources.lookup.post`; nedostupan odgovor se kaže tekstom. |
| B72 §3.3 | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:415,562; import-text/ImportTextHost.tsx | Ulaz „Uvoz postojećeg teksta” je u izborniku Umetni (id importText) i zove requestImportText(); obavezna izjava i oznaka uvezeno. |
| B73 §3.3 | odstupa | odstupa (po dizajnu) | packages/app/src/components/editor/submission-package/messages.hr.ts:25; SubmissionRehearsal.tsx:239 | Predajni paket postoji; „potvrdni kod” nastaje na poslužitelju pri predaji, pa proba kaže „Kod nastaje pri predaji.” (rehearsal.spec.cjs:63 to provjerava). |
| B74 §3.3 | odstupa | čeka Poslužitelja | packages/app/src/host/editor/left/HistorySection.tsx:16; left/LeftSectionsHost.tsx | Povijest je montirana. Ručno „Spremi točku” traži rutu verzija u kontraktu koje nema; gumb nije izmišljen. |
| B75 §3.3 | nedostaje | postoji | packages/app/src/host/editor/work/review/ReviewHost.tsx:102-104 | SendRevisionDialog se otvara jer `send` ima rutu. |
| B77 §3.3 | odstupa | postoji | EditorPageWork.tsx:338,359; SidePanels.tsx:104 (upute.toolsAllowed) | `instructions` je prosljeđen; čl. 8 (dopuštena uporaba alata, FPZG Smjernice) prikazuje SidePanels u Uputama. |
| B78 §3.3 | odstupa | postoji | packages/ui/src/components/onboarding/messages.hr.ts:12-19; src/components/editor/help/EditorHelpMenu.tsx | Prvi koraci su koraci prototipa: Navod s @, Naredbe s /, Pomoć u tekstu. |
| B79 §3.3 | odstupa | odstupa | src/components/editor/EditorPageWork.tsx (WorkPrintExport) | Poslužiteljski PDF/.docx, ne HTML A4. Word dodatno traži stavku u izborniku Izvezi (vidi B80). |
| B80 §3.3 | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:122,576; palette.ts | Stavka „Word (.docx)” u izborniku Izvezi i u paleti otvara dijalog ispisa (askPrintPreview) koji drži poslužiteljski .docx. |
| B81 §3.3 | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:124-125,415-420 | „Više” ima behaviour; Pretvori (toFootnote) i Oznake (ToolbarBookmarks) postoje. |
| B82 §3.3 | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:476-477 (SpeechControls, ReadAloudControls) | Diktiraj i Čitaj naglas su u traci. |
| B84 §3.2 | odstupa | postoji | src/components/editor/commands/palette.ts:65 (requestStructureRail, „Ctrl+\”); layout-prefs/structure-rail.ts; EditorPanelLayout.tsx | Ctrl+\ sada otvara Strukturu (nije više onemogućen); Ctrl+K i Ctrl+/ rade. |
| B85 §3.2 | nedostaje | postoji | packages/editor-core/src/outline/editor.ts:160-166; packages/app/src/host/editor/toolbar/toolbar-keys.ts | ChapterMove (Alt-Shift) je u živom uređivaču; komentar na desni klik je TextMenu. |
| B86 §3.3 | nedostaje | postoji | packages/app/src/host/editor/sealed-self-note/SealedSelfNote.tsx (montiran u MentorMount.tsx); assist/messages.hr.ts:142 | Poruka sebi i kartica „Poruka od prošli put” (ResumeCard) postoje; kartica umjesto trake, kako je u prototipu u Mentoru. |
| B87 §3.3 | nedostaje | postoji | packages/app/src/host/editor/paste-source/messages.hr.ts:3-7; paste-what/messages.hr.ts:15 | Prepoznat izvor s „Dodaj navod” i napomena za zalijepljen tekst postoje. Skočni izbornik oznake je u marks/** (nije u ovom području). |
| B88 §3.3 | nedostaje | čeka Poslužitelja | packages/app/src/host/editor/toolbar/context-button.ts:55-56; StudentToolbar.tsx:245 (PENDING_INSERTS uključuje variant) | Kontekstni gumb „Inačica” postoji; umetanje bloka „Inačica” je u Umetni, ali onemogućeno uz razlog jer se shema v4 ne sprema (PENDING_INSERTS). |
| B90 §3.3 | odstupa | postoji | packages/app/src/host/editor/left/LeftSectionsHost.tsx:519 (SourceNotebookHost) | Bilježnica izvora montirana u lijevom panelu; bez podrške sheme ostaje onemogućena s poštenim tekstom. |
| B93 §3.3 | odstupa | postoji | packages/app/src/host/editor/right/MentorMount.tsx:198 (ConsultPanel); WorkEditorPage.tsx:185 | Konzultacije su montirane u Mentoru. |
| B94 §3.3 | odstupa | postoji | src/components/editor/EditorPageWork.tsx:51,317 (CoverCardMount); pages/CoverDialog.tsx; toolbar/StudentToolbar.tsx (PageFormatDialog) | Oblik stranice i naslovnica su montirani: naslovnica kroz CoverCardMount, dijalog CoverDialog se otvara iz kartice. |
| B95 §3.3 | odstupa | postoji | src/components/editor/addons/MarkerPalette.tsx (nije montiran) | MarkerPalette je montiran u traci (Marker) i u mjehuru odabira. |
| B96 §3.3 | odstupa | odstupa | packages/app/src/host/SignedInHost.tsx:120,140 (RecoveryOffer) | Ponuda je u ljusci SignedInHost, ne u Host.tsx. |
| B98 §3.3 | odstupa | čeka Poslužitelja | packages/app/src/routes.ts; packages/app/app/(host)/rad/[assignmentId]/podrijetlo; WorkEditorPage.tsx:~173 (openOrigin) | Stranica /podrijetlo postoji i vodi se iz „@” okidača (openOrigin), ali je „pending” jer ruta podrijetla čeka Poslužitelja (klijent ide kroz `client/provenance-fake`); OriginPage nije u živom lancu; Usporedi predaje / Pregled runde nisu povezani. |
| B100 §2.3 | odstupa | odstupa | packages/app/src/host/editor/chapter-length/use-chapter-targets.ts:11 | Ciljevi se samo čitaju iz zadatka. |
| B101 §2.3 | postoji | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx (Uredi, id stash, messages.hr.ts menuStash) | „Odloži” je u izborniku Uredi (i u Više kad se traka preklopi), isključena bez označenog teksta; handler je stash radnja (useSelectionActions). |
| B102 §2.3 | nedostaje | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx; view-menu.ts | Sadržaj na listu je u Prikazu; Promjene od predaje je onemogućen s razlogom (PENDING_VIEWS), nije provjereno protiv prototipa. |
| B103 §2.3 | nedostaje | čeka Poslužitelja | left/ChapterPanel.tsx | Rok poglavlja: nema polja u zadatku; ne crta se. |
| B104 §3.2 | odstupa | postoji | src/components/editor/citations/CitationPopover.tsx:58-60 (form onSubmit); editor-core/src/editor/citation-page.ts:5-14 (ED-105) | Enter u polju Stranica šalje obrazac i umeće navod sa stranicom; prečac „:31 + razmak” je implementiran (citation.ts:252, u živom lancu). |
| B105 §2.3 | odstupa | postoji | packages/app/src/host/student/WorkEditorPage.tsx:187,264 (DirectEditSettingHost) | Postavka izravnih izmjena je montirana u radu i u pogledu predaje. |
| B106 §2.3 | odstupa | odstupa | packages/app/src/host/editor/save-status/InputRhythmHost.tsx:21-40 (vraća null) | Ritam se bilježi, a komponenta ne crta ništa u editoru; vidljivo samo na stranici Podrijetlo. |

## Spot-provjera „postoji” redaka (regresije)

| oznaka | rezultat | dokaz |
|---|---|---|
| B13 | potvrđeno | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:63 (EditorToolbarHost) |
| B15 | potvrđeno | src/components/editor/EditorPageWork.tsx:45,290 (EditorPanelLayout) |
| B32 | potvrđeno | src/components/editor/triggers/items.ts |
| B66 | potvrđeno | src/components/editor/EditorPageWork.tsx:35 (EditorHelpDialogs; ime komponente je drugo, nije regresija) |
| B01 | potvrđeno | packages/editor-core/src/sync/labels.ts postoji; StatusBarLive je u EditorPageWork.tsx:42 |

Nema regresija (ocjena „postoji” → lošije) među provjerenima.

## Brojevi (dio B, 80 redaka u obuhvatu + 5 spot-provjera)

(Brojke ovog odjeljka su iz prvog prolaza; trenutno stanje je u tablici Zbroj na vrhu, brojeno skriptom.)

Obuhvat: 74 retka (B02–B106 iz tablice gore).

- postoji: 15
- odstupa: 56
- nedostaje: 3 (B62, B90, B103)
- regresija: 0
- neprovjereno: 0 (svih 14 riješeno)

Zbroj: 12 + 45 + 3 + 14 = 74.

Napomene:
- B90: stari redak tvrdi „montirana”, ali SourceNotebookHost se nigdje ne uvozi ni u HEAD-u ni u c491455. Ocjena je „nedostaje”, a ne regresija.
- B32 u spot-provjeri ima slab dokaz (samo triggers/items.ts); treba dodatni grep prije oslanjanja na njega.
- Spot-provjera ukupno 5 redaka: B01, B13, B15, B32, B66. Bez regresija.

## Revizija dijela C (paritet editora 2) na HEAD 2fcea7dc

Metoda: retci „odstupa” i „nedostaje” (i NOVO s tim ocjenama) iz dijela C provjereni su na današnjem kodu. „Postoji” = u zatvorenom uvoznom lancu koji kreće od `src/app/rad/[assignmentId]/page.tsx` i `packages/app/src/host/student/WorkEditorPage.tsx` (izračunato skriptom nad tsconfig aliasima, 968 datoteka) i montirano u JSX-u. `packages/app/src/host/student/work.tsx` više ne postoji (preimenovan u WorkEditorPage.tsx). Redci s ocjenom „neprovjereno” nisu dovoljno provjereni.

| oznaka retka | staro | danas | dokaz (file:line) | kratko |
|---|---|---|---|---|
| C-01 | nedostaje | postoji | packages/app/src/host/editor/left/ChapterPanel.tsx:188; src/components/editor/… WorkEditorPage.tsx:211 | ChapterHelp se montira iz ChapterPanel, koji ulazi kroz leftSections u WorkEditorPage. |
| C-02 | nedostaje | postoji | packages/app/src/host/editor/assist/messages.hr.ts:16; ChapterHelp.tsx | „Što ovdje ide” je u ChapterHelp, montiranom. |
| C-03 | nedostaje | postoji | packages/app/src/host/editor/assist/advice.ts (uvozi ga ChapterHelp.tsx); messages.hr.ts:61 | Zapažanja „Za pogledati” su montirana. Prag 150 riječi neprovjereno. |
| C-04 | odstupa | postoji | packages/app/src/host/editor/left/LeftSectionsHost.tsx:500 | Nit rada u lijevom panelu: pitanje, hipoteze i tablica hipoteza po poglavljima (threadTable) uz zapažanja cjeline. Provjereno prema kodu i prototipu. |
| C-05 | nedostaje | postoji | assist/messages.hr.ts:99 („Pregled poglavlja”); ChapterHelp | Dijalog postoji u ChapterHelp. „Ipak označi gotovo” neprovjereno. |
| C-06 | nedostaje | postoji | packages/app/src/host/editor/left/LeftSectionsHost.tsx:435 | NextStepCard se montira ako postoji sljedeći korak. |
| C-07 | nedostaje | postoji | LeftSectionsHost.tsx:437 | ResumeCard se montira s onSaveNote („Poruka sebi”). |
| C-08 | nedostaje | postoji | LeftSectionsHost.tsx:469 | QuickJump se montira. Čipovi filtra neprovjereni. |
| C-09 | odstupa | postoji | LeftSectionsHost.tsx:438; assist/messages.hr.ts:164 | BalancePanel je montiran, a ukupni status „Opseg je u granicama.” postoji. |
| C-10 | nedostaje | postoji | packages/app/src/host/editor/left/LeftSectionsHost.tsx:438-446; assist/AssistCards.tsx:112-143 | BalancePanel je montiran u lijevom panelu s gumbom „Predloži raspodjelu opsega” (dvoklik-potvrda armed, distribute() piše ciljeve). |
| C-11 | odstupa | čeka Poslužitelja | packages/app/src/host/teacher/changes-since-review/ChangesSinceReview.tsx:61 (markWorkReviewed); packages/app/src/host/editor/comments/messages.hr.ts:102 | „Označi kao pregledano” postoji samo za cijeli rad (`work.review.post`). Nedostaje ruta za oznaku po poglavlju, npr. `work.review-chapter.post` `{documentId, nodeId}`; UI nije dodan. |
| C-12 | odstupa | postoji | ChapterPanel.tsx:184; ChapterHelp onPlan (ChapterPanel.tsx:191); assist/messages.hr.ts:183,187 | Svrha i plan poglavlja, „+ Upiši plan”. |
| C-13 | nedostaje | postoji | packages/app/src/host/editor/assist/ChapterHelp.tsx:84-91; assist/messages.hr.ts:192-194 | „Moji zadaci (N otvorenih)” i „+ Moj zadatak” se crtaju u ChapterHelp (montiran, vidi C-03), gumb samo kad je editable. |
| C-14 | odstupa | postoji | LeftSectionsHost.tsx:73 | Odložena građa i bilježnica izvora su u lijevom panelu, a bilježnica je i u Mentoru (NotebookMount). Jedno mjesto po poglavlju, kao u prototipu. |
| C-15 | odstupa | postoji | packages/app/src/host/editor/assist/ChapterHelp.tsx:96; assist/messages.hr.ts:205 | „Izvori u poglavlju (N)” je Details u ChapterHelp, uz sourceLabels poglavlja. |
| C-16 | odstupa | postoji | src/client/revision-due.ts; left/LeftSectionsHost.tsx; revision-due.test.ts; left/revision-due-mount.test.ts | Rok dorade se čita s `work.revision-due.get`. Čeka Poslužitelja je samo fakultetski rok (nema studentske rute). |
| C-17 | odstupa | postoji | LeftSectionsHost.tsx:500 (ThreadPanel) | Isto kao C-04: tablica i zapažanja cjeline (wholeNotes) postoje u ThreadPanelu. |
| C-18 | nedostaje | postoji | packages/app/src/host/editor/left/LeftSectionsHost.tsx:368 (StartWizard) | Čarobnjak je montiran. Uvjet „prazan rad” nije potvrđen. |
| C-19 | nedostaje | čeka Poslužitelja | assist/messages.hr.ts:245 (samo tekst) | Čeka Poslužitelja: nema rute za dodatni ili poništeni rad (postoji samo `student-work.start.post`, jedan rad po zadatku), pa se gumb ne crta. |
| C-23 | odstupa | postoji | bibliography/student/StudentBibliographyHost.tsx:214 | „Za dopuniti” ima gumb „Dopuni” koji otvara uređivanje izvora. |
| C-24 | nedostaje | postoji | packages/app/src/host/editor/comments/messages.hr.ts:33,40; CommentsPanel.tsx; walk.dom.test.ts; suggestions.dom.test.ts | Obilazak „Riješi redom” (Preskoči, Riješeno dalje) i „Stavi u međuspremnik” provjereni su testom walk.dom.test.ts; prijedlozi su vrsta „prijedlog” i ruta prijedloga (suggestions.dom.test.ts). |
| C-25 | odstupa | postoji | packages/app/src/host/editor/comments/CommentsPanel.tsx:29 („Prije i poslije”) | Usporedba prije i poslije je u komentaru. |
| C-31 | odstupa | postoji | packages/app/src/host/editor/status/status-model.ts:45-69; host/editor/status/messages.hr.ts:34 | Necitirani izvori, Potvrde i Obrasci čitaju se iz poslužitelja. Zahtjevi fakulteta: čeka Poslužitelja (nema studentske rute za pravila fakulteta), tekst „Čeka Poslužitelja: pravila fakulteta student ne može pročitati.” Test: status-model.test.ts. |
| C-32 | nedostaje | postoji | packages/app/src/host/editor/mentor/DefensePanel.tsx (uvozi ga MentorCard, montiran u right/MentorMount.tsx:191) | Kostur za obranu je montiran (ED-113). |
| C-33 | nedostaje | postoji | work/consult/ConsultPanel.tsx:35 (ConsultRecords); right/MentorMount.tsx:198 | Zapisnik je montiran u studentskom Mentoru. Privatnost prema prototipu neprovjerena. |
| C-34 | nedostaje | postoji | packages/app/src/host/editor/writing-session/WritingSessionHost.tsx; writing-session/messages.hr.ts:11,18; WorkEditorPage.tsx | Sesija pisanja (ED-77) je živa. |
| C-39 | odstupa | odstupa | src/components/editor/sources/proofs/messages.hr.ts:57 | Blaži tekst, prihvaćeno odstupanje (B-8). |
| C-40 | odstupa | čeka Poslužitelja | src/components/editor/sources/proofs/SourceProofsPanel.tsx:34 | Skok na navod postoji; uklanjanje potvrde nema rute u kontraktu. Bez lažnog gumba. |
| C-42 | nedostaje | zatvoreno (klijent) | packages/app/src/host/editor/proof-marks/{proof-marks-plugin.ts,ProofMarksHost.tsx,proof-marks.test.ts}; montirano u SourcesMention.tsx | Navod izvora s potvrdom dobiva has-proof, data-has-proof i naslov o potvrdi (čita student.source-proofs.get po izvoru). Zasebnog prozorčića nema: potvrda stoji u naslovu oznake, a dijalog potvrde otvara se iz popisa izvora. |
| C-43 | odstupa | postoji | src/components/editor/sources/quick-source/server-lookup.ts | Lookup je spojen na `sources.lookup.post`. |
| C-44 | odstupa | zatvoreno (klijent) | StudentBibliographyHost.tsx:346 requestNewSource(document, isbn); SourcesMention.tsx:142 initialIdentifier; messages.hr.ts scanFilled | Pročitan ISBN upisuje se u polje brzog unosa; traženje ide postojećom rutom sources.lookup.post. |
| C-45 | odstupa | postoji | src/components/editor/citations/CitationPopover.tsx; sources-mention/citation-labels.ts | Polje „cit. prema” je u popoveru i u vidljivom tekstu. |
| C-46 | odstupa | postoji | packages/app/src/host/editor/proof-requests/ProofRequests.tsx | Student vidi otvorene zahtjeve mentora za potvrdu. |
| C-47 | postoji | postoji | bibliography/student/StudentBibliographyHost.tsx:308-318 (Unavailable); proof-requests/ProofRequests.tsx:79 (RecommendedSources) | Preporuke mentora čitaju se uživo (zadatak) uz poštenu poruku o grešci, ponovni pokušaj i stanje „odjavljen”. Tekst „zasad nisu dostupne” ostaje samo kad nema zadatka (assignmentId). |
| C-48 | postoji | čeka Poslužitelja | sources-mention/LiteratureList.tsx:94; sources-mention/RequiredLiterature.tsx | Obvezna literatura se čita uživo (courseId). Mrežni izvori nemaju rutu u ugovoru; ostatak retka je zatvoren. |
| C-49 | nedostaje | postoji | bibliography/student/source-keep.ts; source-plan.ts; StudentBibliographyHost.tsx | Plan i zadržavanje izvora izgrađeni. |
| C-51 | odstupa | zatvoreno (klijent) | StudentBibliographyHost.tsx:192-198 (consultedList, data-consulted), source-keep.ts | Popis konzultirane literature iz izvora označenih „zadrži”; oznaka je na uređaju (poruka keepDevice), bez poslužitelja. |
| C-52 | odstupa | zatvoreno (klijent) | src/components/editor/sources/proofs/{SourceProofsPanel.tsx,note-from-proof.ts,messages.hr.ts}; source-notebook/SourceNotebookHost.tsx; note-from-proof.test.ts | Gumb „Napravi bilješku” u dijalogu potvrde otvara obrazac bilježnice izvora s izvorom, stranicom i bilješkom; sprema postojeća ruta bilješki. |
| C-53 | odstupa | postoji | src/components/editor/parts/WorkPartsDialog.tsx:79; parts/messages.hr.ts:2-3; work-parts.test.tsx:26 | Naziv „Dijelovi rada” i uvod; zaglavlja Ispred/Iza teksta. |
| C-54 | odstupa | postoji | src/components/editor/parts/WorkPartsDialog.tsx:70; parts/messages.hr.ts:5-10 (hints); work-parts.test.tsx:27 | Polja prototipa i kratki opis uz svaku sklopku. |
| C-55 | odstupa | čeka Poslužitelja | packages/editor-core/src/editor/extensions-v4.ts:526 | Poveznica u v4 je u editor-coreu; živa pohrana sheme v4 čeka Poslužitelja. |
| C-56 | odstupa | postoji | packages/app/src/host/editor/rich-blocks/RichBlocksHost.tsx; toolbar/StudentToolbar.tsx:515 | Alati bogatih blokova dostupni kroz Umetni. |
| C-57 | odstupa | postoji | toolbar/StudentToolbar.tsx:113-116 | Umetni ima kemiju (chem) i Poveznicu (link). |
| C-58 | nedostaje | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:339; toolbar/view-menu.ts:48 | Prekidač „Tipografija dok tipkam” je dodan. |
| C-59 | odstupa | postoji | packages/editor-core/src/typography/croatian-quotes.ts:89-103; croatian-quotes.test.ts:145,152 | „ - ” u „ – ” i „...” u „…”. |
| C-60 | odstupa | postoji | packages/app/src/host/editor/table/paste-table.ts; table/TableHost.tsx (paste handler, TableSelectionBar); table/TableSelectionBar.tsx; table/table-edit.ts; paste-table.dom.test.ts; table-selection-bar.dom.test.ts | Tablica zalijepljena iz Excela ili Worda postaje blok tablice (v4). Dok je blok tablice odabran, traka (TableBar) dodaje i uklanja redak i stupac, zaglavlje, pruge, položeno, spaja i razdvaja ćelije i postavlja boje; ćelija se bira klikom (Shift+klik za pravokutnik). Rad koji nije v4 ili se ne može uređivati dobiva poruku s razlogom; izmjenu koju dokument ne prihvaća traka odbija bez promjene. |
| C-63 | postoji | postoji | packages/app/src/host/editor/bibliography/student/footnote-list.ts; sources-mention/citation-labels.ts, CitationLabels.tsx; editor-core/src/editor/atoms-v3.ts (footnoteSystemKey) | Stil „fusnote” (postavka ustanove) čita se iz student.text-check-config.get: navodi i fusnote u tekstu broje se zajedno (samo prikaz), popis „Bilješke” (puna bilješka, Ibid., nav. dj., cit. prema) izvodi deriveFootnoteNotes; ako se rad ne može projicirati, kaže se „nije moguće izvesti”. Bilješke se oblikuju prema FPZG. |
| C-64 | odstupa | čeka Poslužitelja | src/components/editor/print-export/docx-download/WorkPrintExport.tsx:51; print-export/PrintExportDialog.tsx:72; print-export/messages.hr.ts:10 | Sadržaj dijelova Word datoteke (naslovnica, izjava, sadržaj, popisi, kazalo, bilješke) slaže poslužitelj; dijalog to kaže tekstom „Čeka Poslužitelja”. |
| C-65 | odstupa | postoji | packages/app/src/host/editor/formula/FormulaHost.tsx:37,92 (ED-128); toolbar/StudentToolbar.tsx uvozi FormulaHost | Dijalog kemijske formule montiran; gating na v4 kroz formulaHostHr.disabledSchema. |
| C-66 | odstupa | postoji | packages/app/src/host/editor/rich-blocks/RichBlocksHost.tsx; toolbar/StudentToolbar.tsx:360,515,609,820 | Blok koda je u Umetni (codeBlock, v4); Strani jezik i Okvir kroz useRichBlocks. |
| C-67 | odstupa | postoji | packages/app/src/host/editor/rich-blocks/RichBlocksHost.tsx:11-34; toolbar/StudentToolbar.tsx:515,609 | Okvir (applyBox/removeBox) montiran u Umetni, samo v4 (richBlockSupport). |
| C-68 | odstupa | postoji | src/components/editor/crossref/messages.hr.ts; CrossReferenceDialog.tsx; packages/editor-core/src/editor/cross-references.test.ts | Dijalog nudi poglavlja, prikaze (tablice i slike), formule, ispise i definicije/teoreme, kao prototip (features.js xrefText); redak „Samo poglavlja” je bio zastario. Test: cross-references.test.ts. |
| C-69 | nedostaje | postoji | packages/app/src/host/editor/stem/QuoteReviewCard.tsx; right/PregledGroup.tsx:110 | Kartica je montirana. Oznaka hint qbad neprovjerena. |
| C-70 | nedostaje | postoji | packages/app/src/host/editor/right/PregledGroup.tsx:125 (quoteCheckNeedsV4) | Za rad koji nije v4 kartica kaže zašto nije dostupna umjesto da nestane. |
| C-71 | nedostaje | postoji | packages/app/src/host/editor/stem/latex-export-menu.ts; toolbar/StudentToolbar.tsx:67,366,710,715 | LaTeX (.tex) je u izborniku Izvezi. |
| C-72 | nedostaje | postoji | left/ChapterPanel.tsx:184-191 | Dijalozi Svrha i Plan poglavlja postoje u assist/ChapterHelp.tsx, uz polja u ploči poglavlja. |
| C-73 | nedostaje | postoji | writing-session/WritingSessionHost.tsx; messages.hr.ts:11 („Sesija pisanja” u podnožju) | Traka sesije je živa. Dijalog „Završi” nije potvrđen. |
| C-74 | nedostaje | postoji | vidi C-01 i C-05 | Izbornik uloge i pregled poglavlja su montirani. |
| C-75 | nedostaje | odgođeno | packages/app/src/host/editor/toc/toc-model.ts; toc/SheetToc.tsx | Sadržaj je montiran, ali bez brojeva stranica i popisa ispisa (grep prazan); plan val 10. |
| N-04 | — | zatvoreno (klijent) | packages/app/src/host/editor/proof-requests/proof-requests.ts; status/status-model.ts | Student čita zahtjeve za potvrdu: `proof-requests/proof-requests.ts` (ProofRequests, RecommendedSources) i `status/status-model.ts` (readProofRequests za probu predaje). |
| N-05 | — | zatvoreno (klijent) | bibliography/student/StudentBibliographyHost.tsx:308-318; proof-requests/ProofRequests.tsx:79 | Preporuke mentora čitaju se uživo u StudentBibliographyHost (RecommendedSources). Tekst „zasad nisu dostupne” ostaje samo kad nema zadatka (assignmentId). |
| N-07 | — | čeka Poslužitelja | packages/editor-core/src/editor/extensions-v4.ts:526 | v4 se uređuje i prikazuje, ali spremanje v4 čeka Poslužitelja; blokovi su do tada onemogućeni uz razlog. |
| N-08 | — | postoji | formula/FormulaHost.tsx; formula/render.ts:15; render.test.ts:18; FormulaDialog.tsx (wordWaiting) | Kemija kroz mhchem provjerena testom. OMML u Word datoteci slaže poslužitelj; dijalog piše „Čeka Poslužitelja”. |
| N-09 | — | postoji | packages/app/src/host/editor/rich-blocks/RichBlocksHost.tsx | Okvir i Strani jezik montirani. |
| N-10 | — | čeka Poslužitelja | git grep „Mrežni izvori” bez pogotka | Mrežni izvori (pretraga weba): ugovor nema rute za pretragu; klijent ih ne smije izmišljati. |

Spot-provjera postoji redaka (bez regresije): C-20, C-21, C-22 (StudentBibliographyHost.tsx, WorkEditorPage.tsx:293, u živom lancu); C-30 (EditorPageWork.tsx); C-35 (sources/proofs/editor-source-proofs.ts u živom lancu); C-37 i C-76 (u živom lancu). Nisu nađene regresije. Provjera je bila samo postojanje i montiranje, ne dubinsko čitanje.

Brojke (tablica): postoji 22, odstupa 29, nedostaje 13, odgođeno 1, regresija 0, neprovjereno 0. Ukupno 65.
Neprovjereno: nijedan redak (svih 8 riješeno).

## Revizija dijela D (docs/nalazi/paritet-editor-2.md, redovi 372–471)

Repo: C:\ductura\wt-editor, HEAD 2fcea7dc (ed/cijeli-editor). Napomena: sesija je ranije radila na 71e94eb8; grana se u međuvremenu pomaknula, pa su dokazi ovdje provjereni na 2fcea7dc.

Ulazna točka uživo: `packages/app/app/(host)/rad/[assignmentId]/page.tsx` → `packages/app/src/host/student/WorkEditorPage.tsx` (stari `host/student/work.tsx` više ne postoji). Iz nje: `EditorPageWork` (WorkEditorPage.tsx:173), `StudentToolbar` (:176), `PregledHost`/`PregledGroup` (:182). `MentorMount.tsx` montira `MentorCard` i `ConsultPanel` (MentorMount.tsx:198).

Legenda: postoji / odstupa / nedostaje / odgođeno / regresija / neprovjereno. „staro” = ocjena iz dokumenta; „danas” = ocjena na 2fcea7dc.

| oznaka retka | staro | danas | dokaz (file:line) | kratko |
|---|---|---|---|---|
|  D01 | odstupa | postoji | WorkEditorPage.tsx:173; MentorMount.tsx | MentorMount: traka s „Podrijetlo” (onOrigin) i „Usporedi s …” (useMentorCompare); radnje kroz onAction (D08). |
| D02 | nedostaje | postoji | MentorCard.tsx (badgeCount); MentorMount.tsx | Značka se računa u MentorCard, a MentorCard je sada montiran kroz MentorMount. Prikaz značke na grupi nije provjeren (neprovjereno). |
| D03 | odstupa | postoji | packages/app/src/host/editor/mentor/MentorCard.tsx; src/components/editor/mentor/work-state/after-stage.ts; MentorWorkState.tsx | Stanje, značka, sljedeća etapa i priprema u MentorCard; etape nakon predaje iz `work.thesis-stage.get` (after-stage.ts). Točkasti separatori maknuti iz WorkTimeline.tsx. |
| D04 | odstupa | postoji | MentorMount.tsx; MentorCard.tsx; mentor-model.ts:42 | Uloga-ovisna stanja su sada montirana. Točni tekstovi po stanju nisu provjereni (neprovjereno u tekstu). |
| D05 | nedostaje | postoji | mentor-model.ts:42-75; MentorMount.tsx | Zbirno stanje review / revise / accepted dolazi kroz montirani MentorCard. |
|  D07 | odstupa | postoji | MentorWorkState.tsx:40-41 | `inDaysText` (mentor/days.ts) je u MentorWorkState i StagesCard. |
|  D08 | odstupa | postoji | ReviewHost.tsx:79-118; MentorCard.tsx (nema onAction) | MentorCard prima `onAction`: „Riješi redom” otvara Komentare, „Pošalji doradu” i proba predaje traže postojeće dijaloge (`requestRevisionAction`). „Odobravam predaju” (suglasnost) nije u studentskom Mentoru: pisanje suglasnosti čeka Poslužitelja (vidi D22). |
|  D09 | odstupa | postoji | StagesCard.tsx:28-60 | StagesCard: rok s „(za N dana)” (DateLine days). |
|  D10 | odstupa | postoji | WorkMentorSections.tsx:17-26; RevisionPanel.tsx:173 | Nastavnička stranica montira WorkMentorSections s `mayEditDue`; StagesCard ima dijalog uređivanja roka i naziva. |
|  D12 | odstupa | postoji | E/mentor/messages/messages.hr.ts:2-4 | WorkMessages: oznaka „novo” iz zapisa posjeta (`mentor/messages/seen.ts`), odjeljak se sam otvori kad ima novih, brojač uz karticu Mentor. |
| D15 | odstupa | postoji | MentorMount.tsx:198 (consult=ConsultPanel, slotsCall) | ConsultPanel s termin-slotovima je sada montiran za studenta. Drugi termin i ukloni nisu provjereni (neprovjereno u detaljima). |
| D16 | nedostaje | postoji | packages/app/src/host/editor/work/consult/ConsultSlots.tsx:~220-245; ConsultPanel.tsx; MentorMount.tsx | Polje teme i priloga pripreme postoje; blok „Zatraži konzultacije” nije prikazan nakon predaje (prop `readOnly`) kao u mentor2. Testovi: ConsultSlots.preparation.dom.test.ts. |
| D17 | nedostaje | čeka Poslužitelja | ConsultRecords.tsx | Potvrđujem i Imam primjedbu prikazani onemogućeni s tekstom „čeka Poslužitelja” (nema rute za potvrdu zapisnika); primjedba se do tada upisuje kao bilješka uz zapis. |
| D18 | nedostaje | postoji | MentorCard.tsx:73-83; mentor-model.ts:101; MentorMount.tsx | Priprema za konzultacije (prepText) je montirana kroz MentorCard. |
|  D19 | nedostaje | čeka Poslužitelja | MentorMount.tsx (howText={null}) | Ruta za tekst „Kako mentor radi” ne postoji (nema `work.mentor-how.get/put`); kartica kaže „nedostupno, čeka Poslužitelja”. |
| D20 | odstupa | odstupa | H/editor/left/HistorySection.tsx; WorkEditorPage.tsx:ImportHost | Izjave i uvoz su u drugim dijelovima sučelja, ne u Mentoru. Zadržano. |
| D21 | odstupa | čeka Poslužitelja | SubmissionRehearsal.tsx (red „form.formNotRun”) | Kvačice obrazaca fakulteta traže API; do tada red kaže da provjera nije pokrenuta. Dodatno: zamijenjen „·” zarezom. |
|  D22 | odstupa | postoji | packages/app/src/host/editor/mentor/mentor-model.ts (consentLine); MentorCard.tsx:110,119 (ConsentRow); MentorMount.tsx; SubmissionRehearsal.tsx:133,187 | Redak „Suglasnost mentora” čita `work.mentor-consent.get`; kad poslužitelj ne daje, „čeka Poslužitelja: suglasnost se ne može pročitati”. Pisanje suglasnosti je mentorova radnja na nastavničkoj strani. Test: consent.test.ts. |
| D23 | odstupa | postoji | MentorMount.tsx:210; mentor/DefensePanel.tsx | „Kostur za obranu” (ED-113) je montiran uz pripremu, uz „Nakon predaje” u MentorWorkState. |
| D25 | nedostaje | odgođeno | rehearsal-model.ts:49-83; INVENTAR §5 | Sažetak nije u shemi dokumenta (val 5). Odluka: odgođeno. |
|  D26 | odstupa | postoji | WorkTimeline.tsx:54-57 | WorkTimeline: crta „danas” (`work-timeline.ts`, todayIndex). |
| D27 | odstupa | postoji | teacher/mentorships/MyStudents.tsx; messages.hr.ts (colStage, yoursMilestone) | Tablica „Student i rad / Etapa / Stanje”, „čeka Vas” prvo. |
| D28 | postoji | postoji | packages/app/src/host/editor/status (rehearsalSupplementsFor); SubmissionRehearsal.tsx (commentsFailed, ~154,171-174,268); src/components/editor/submission-rehearsal/messages.hr.ts | Ožičenje je postojalo (stara bilješka „props nisu proslijeđeni” je zastarjela). Tekstovi su poštena stanja: „Čeka Poslužitelja: …” za suglasnost i obrasce; komentari razlikuju učitavanje od greške. Zahtjevi fakulteta: čeka Poslužitelja (nema studentske rute za pravila fakulteta). |
| D32 | odstupa | postoji | src/components/replay/ReplayView.tsx (Timeline, stepsOf, changeAt) | Korak po promjenama i klizač (Timeline) postoje; testovi prolaze. |
|  D34 | odstupa | postoji | src/components/editor/diff/SubmissionComparisonDialogs.tsx (grep: nigdje nije uvezen) | „Pregled runde” je montiran (`teacher/work/RoundButton.tsx` preko MentorCompare). „Što je novo” i „Podrijetlo teksta” čekaju Poslužitelja: ruta usporedbe nacrta i ruta podrijetla. |
|  D35 | nedostaje | postoji | review-model.ts:26-28; student/work.tsx:119 → WorkEditorPage.tsx | Natpis „Runda N čeka Vaš pregled” sada je i na nastavničkoj stranici (`RoundButton.tsx`, `useRound`); broj runde je najviši živi zahtjev za doradu. |
| D36 | odstupa | postoji | VersionComparison.tsx (mode "with", Select „Usporedi s …”) | Jedan izbornik „Usporedi s …” već je u načinu "with" (WorkHistoryDialog, ReviewHost, MentorCompare); Od/Do ostaje samo na stranici. „/predaje” ostaje onemogućena. |
| D38 | odstupa | postoji | CommentsPanel.tsx (Više, „Uz tekst”, anchorView); marks/comment-anchors.ts; CommentsHost.tsx | Prekidač „Uz tekst” pomiče svaku karticu na redak njezine oznake u tekstu (commentTop), ponovno poravnava pri pomicanju; kartice bez mjesta ostaju na svom redu. Pokriveno jsdom testom comments/alongside.dom.test.ts (marginTop prema coordsAtPos, brisanje pri isključenju, onemogućeno bez anchorView). |
| D39 | odstupa | postoji | MentorMount.tsx:198 (studentCriteriaCall); ConsultPanel.tsx | Student kriteriji se prosljeđuju u ConsultPanel. Brojač „X od 6” i napomena nisu provjereni (neprovjereno u detaljima). |
| D40 | postoji | postoji | packages/app/src/host/editor/work/consult/StudentCriteria.tsx:18-39; consult/messages.hr.ts:105-106; right/MentorMount.tsx:198 | Stanja učitavanje / nedostupno / nije nađeno / odjavljen postoje u montiranom ConsultPanelu (StudentCriteria). |
| D42 | odstupa | postoji | CommentsPanel.tsx:128-146; CommentsHost.tsx:47-105 | Kartica Komentari je montirana nad pravim portom. |
| D43 | nedostaje | postoji | src/client/comments.ts; comments/CommentsPanel.tsx; src/client/comments.test.ts; comments/kinds-note.dom.test.ts | Vrsta komentara se čita iz rute komentara (comments.ts) i prikazuje u kartici. |
|  D44 | nedostaje | postoji | CommentsPanel.tsx:134-141; CommentsHost.tsx:101 (seen=Infinity) | Zapis posjeta postoji (`comments/seen-store.ts`); „novo” radi nakon prvog posjeta. |
|  D47 | nedostaje | čeka Poslužitelja | port.ts:56-57,124-126 | Ruta za potvrdu i vraćanje komentara ne postoji (`confirm`, `sendBack`); student ne vidi „čeka potvrdu”. |
| D48 | nedostaje | postoji | CommentsPanel.tsx:199-201; model.ts:132 | Brzi odgovori su montirani. |
| D49 | odstupa | postoji | src/client/comments.ts (createGeneralComment, sidro null); comments/CommentsPanel.tsx; src/client/comments.test.ts | Opći komentar bez sidra postoji. |
| D51 | odstupa | odstupa | CommentsPanel.tsx („Više”) | „Što sam promijenio/la” (usporedba) je u izborniku. „Dnevnik” isključen: čeka Poslužitelja, nedostaje ruta za zapis dorade po rundama (npr. `work.revision-log.get`). |
| D53 | odstupa | postoji | src/client/comments.ts; comments/CommentsPanel.tsx; src/client/comments.test.ts | Runda komentara se izvodi kao 1 + broj predaja s manjom revizijom. |
| D54 | odstupa | odstupa | T/comment-bank/CommentBank.tsx (#495) | Banka komentara je za nastavnika; model se razlikuje od prototipa. |
| D55 | odstupa | postoji | CommentsPanel.tsx (obrazac Novi komentar); addons/speech.ts | „Diktiraj” / „Stani” u obrascu; preglednik prepoznaje govor (hr-HR), tekst se dodaje na kraj komentara; bez podrške preglednika gumb je isključen s razlogom. |
|  D56 | nedostaje | čeka Poslužitelja | port.ts:57,126 (addPlace odbijen) | Komentar na više mjesta: nema rute `addPlace`. |
| D57 | odstupa | postoji | CommentsHost.tsx:85 (SuggestionCard viewer="student") | Student ima Prihvati i Odbij kroz CommentsHost. Ispravna montaža potvrđena; ponašanje nije provjereno. |
| D59 | odstupa | postoji | PregledGroup.tsx:34-62; WorkEditorPage.tsx:182 | Početni zaslon Pregleda je montiran. |
| D60 | odstupa | postoji | E/review/checks.ts; review/messages.hr.ts; review.test.ts | 15 vrsta: dodane „Tvrdnja bez izvora”, „Pojam”, „Kratica” i „Prijelaz” (pravila u pregledniku, bez AI-ja); uključuje ih popis provjera s poslužitelja. |
| D62 | nedostaje | čeka Poslužitelja | ReviewPanel.tsx („U komentar”, isključeno) | Gumb s razlogom: komentari još ne primaju vrstu i mjesto iz nalaza provjere (nedostaje `kind` i sidro u ruti stvaranja komentara). |
| D63 | odstupa | postoji | PregledGroup.tsx:34-40 (VIEWS uključuje brojke) | Pogled „brojke” je u VIEWS. Zasebni prikaz nije provjeren (neprovjereno u sadržaju). |
| D64 | nedostaje | postoji | PregledGroup.tsx; H/editor/stem/QuoteReviewCard.tsx | QuoteReviewCard je montiran u PregledGroup. |
| D65 | odstupa | postoji | review/checks.ts (structureChecks `noCaption`, documentChecks `ref`); review/model.ts (figure); review.test.ts | Tablica ili slika bez naslova javlja se u Pregledu; spomen „Tablice 3” prije prethodne također. |
| D67 | postoji | postoji | PregledGroup.tsx (TextFixesPanel); TextFixesPanel.tsx:40-102 | Ispravljeno: TextFixesPanel je montiran. Stara ocjena „postoji” je ispravna. |
| D68 | odstupa | postoji | TextFixesPanel.tsx (step „Riješi redom”) | Prolaz kroz nalaze je u montiranoj komponenti. Tekst koraka nije ponovo provjeren. |
| D69 | odstupa | postoji | comments/my-changes.tsx; src/client/submitted-round.ts; src/client/submitted-round.test.ts | Student vidi „Promjene od zadnjeg slanja” iz `work.submitted-round.get` i `work.compare.get`; 403 daje „Čeka Poslužitelja.”. |
|  D70 | odstupa | postoji | review/ReviewPanel.tsx:101-123; review/digest.ts | Sažetak rada: `right/WorkDigest.tsx`. Komentare, zahtjeve fakulteta i literaturu ne čita, i to piše u sažetku (čeka Poslužitelja: čitanje radnog pitanja). |
| D78 | odstupa | odstupa | DeclarationStep.tsx:21-30 | Izjava je korak predaje, nije u editoru. |
| D79 | nedostaje | odgođeno | T/assignment-create AI_PURPOSES | Ovisi o pomoćniku (val 7). |
| D87 | odstupa | odstupa | E/triggers/items.ts:42-46; triggers/messages.hr.ts:26-28; SourcesMention.tsx:114 | „/podrijetlo”, „/fakultet”, „/sastavnice” i „/predaje” imaju run (predaje otvara „Povijest i usporedba” iz #1418, dok je domaćin nudi). „/runda” je za mentora i ostaje onemogućen u studentskom editoru. |
| D88 | odstupa | postoji | E/layout-prefs/RightPanel.tsx:94-98 | Pet grupa; značke na Komentarima, Mentoru (nove poruke) i Uputama (blokirajuće). |
| N01 | NOVO-odstupa | odstupa | SourcesMention.tsx:114 | Poveznica iz editora postoji, ali stranica nije potvrda predaje i paleta je nema. Zadržano. |
| N02 | NOVO-nedostaje | postoji | ReviewHost.tsx (send gumb, ako port.send); review-model.ts:46-49 | LIVE_PORT ima send; „Pošalji doradu” je živ. Stara ocjena „nedostaje” je zastarjela. |
| N03 | NOVO-nedostaje | postoji | CommentsPanel.tsx (data-work-line), comments/messages.hr.ts workLine | Redak stanja na vrhu kartice: kod mentora / nije poslan, runda, broj otvorenih komentara. Veza „Stanje rada” nije dodana. |
| N05 | NOVO-nedostaje | postoji | PregledGroup.tsx:19-20, 39 (VIEWS uključuje savovi) | Podprikaz „Šavovi” je u VIEWS. |

### Spot provjere postoji (5 redaka)

| oznaka retka | staro | danas | dokaz (file:line) | kratko |
|---|---|---|---|---|
| D13 | postoji | postoji | src/components/editor/mentor/messages/WorkMessages.tsx | Nije se pokvarilo; montirano za studenta. |
| D45 | postoji | postoji | CommentsPanel.tsx:334 (Ctrl/Cmd+Enter, Escape) | Nije se pokvarilo. |
| D46 | postoji | postoji | CommentsPanel.tsx:171-172; CommentsHost.tsx:85-93 | Nije se pokvarilo. |
| D58 | postoji | postoji | T/comments/TeacherCommentsPanel.tsx; T/work/pages.tsx:183 | Nije se pokvarilo. Teacher-only, ali montirano. |
| D61 | postoji | postoji | E/review/ReviewPanel.tsx:87-99 | Nije se pokvarilo; „Vrati sve” i „Nije greška” postoje. |

### Brojke

(Brojke ovog odjeljka su iz prvog prolaza; trenutno stanje je u tablici Zbroj na vrhu, brojeno skriptom.)

Redovi tablice (60): postoji 17, odstupa 30, nedostaje 10, odgođeno 2, regresija 1, neprovjereno 0.
Spot provjere postoji (5): D13, D45, D46, D58, D61 su postoji, bez regresije.
Dodatna regresija ocjene izvan tablice: D89 (staro postoji, danas odstupa; WorkMentorSections montiran samo za studenta, teacher nema Etape ni Poruke). Potvrditi čitanjem T/work/pages.tsx:182.

## Revizija dijela E paritet-editor-2 (stanje na HEAD, 1. 12. 2026)

Izvor: `docs/nalazi/paritet-editor-2.md` r.472–588. Metoda: „postoji” = montirano u živom studentskom editoru. Stupac „staro” je ocjena iz revizije 23. 11. (stupac „Danas” u dokumentu). Stupac „danas” je ocjena na trenutnom kodu.

Napomena o lancu montiranja: `packages/app/src/host/student/work.tsx` više ne postoji (obrisan, 186 redaka, u rasponu c491455..HEAD). Živi ulaz je `packages/app/app/(host)/rad/[assignmentId]/page.tsx` → `packages/app/src/host/student/WorkEditorPage.tsx` → `EditorPageWork` (WorkEditorPage.tsx:173) s `StudentToolbar` kao `toolbar` (WorkEditorPage.tsx:176).

Obuhvaćeno je 67 redaka (ocjena 23. 11. ili NOVO je odstupa/nedostaje). Retci koji nisu provjereni dubinski označeni su „neprovjereno”.

| oznaka retka | staro | danas | dokaz (file:line) | kratko |
|---|---|---|---|---|
| r.476 §2.6 Preskoči na tekst | odstupa | postoji | src/components/editor/EditorPageWork.tsx:317-321 | Poveznica je u hostu rada (EditorPageWork), uz onu u src/app layoutu. |
| r.477 Prekidač Pisanje / Kako vidi nastavnik | nedostaje | postoji | WorkEditorPage.tsx:157 (teacherHref); ShellView.tsx:73-84 (opcija s href) | Opcija „Kako vidi nastavnik” se crta s poveznicom. |
| r.478 Statična traka #tools | postoji | postoji | packages/app/src/host/editor/toolbar/ToolbarBehaviour.tsx (useFold, ED-30), ToolbarBehaviour.module.css:44 | Traka je 44 px visoka od 1051 px; ispod toga se alati preklapaju u „Više” (na telefonu „Brzi alati”), glavni izbornik ne pomiče redak. Zasebna komponenta ToolbarRow je uklonjena jer je to već gradila glavna grana. |
| r.479 Raspored studenta (Navod, Komentar, Za provjeru, Oznake, brojači, Pošalji mentoru) | nedostaje | postoji | StudentToolbar.tsx; ToolbarBehaviour.tsx (ToolbarContext) | Na traci su Navod, Komentar, Za provjeru, Oznake, brojači, Pošalji mentoru, izbornik Uredi i kontekstni gumb (ToolbarContext). |
| r.481 Traka nastavnika | odstupa | odstupa | packages/app/src/host/teacher/work/pages.tsx:229-249 | Kartice (komentari, banka, promjene, izvori), ne traka. Nema općeg komentara ni „Dokle sam stao”. |
| r.482 Raspored „predano” | odstupa | postoji | packages/app/src/host/student/submission/SubmittedWork.tsx; WorkEditorPage.tsx (sheetBody) | Predani rad prikazuje onemogućenu traku i tekst rada u editoru samo za čitanje. |
| r.483 Brojači Za provjeru / Otvoreni komentari | odstupa | postoji | packages/app/src/host/editor/toolbar/ToolbarCounters.tsx:53-67 | Brojači i zbroj uz „Pošalji mentoru”. |
| r.484 Izgled gumba (Ikone / riječi) | nedostaje | postoji | ToolbarBehaviour.tsx:97,119-125,257 (data-look, lookIcons/lookBoth/lookWords) | Izgled se bira i primjenjuje (data-look). |
| r.485 Sklapanje po širini (fit) | nedostaje | postoji | StudentToolbar.tsx:411 (fit: true); ToolbarBehaviour.tsx:194 (ključ s width) | Sklapanje po širini radi, regresija zatvorena. |
| r.486 Roving fokus, Alt+F10 | odstupa | postoji | packages/ui/src/components/editor-toolbar/EditorToolbar.tsx:41-48 | Traka ima data-roving i data-command-trigger; Alt+F10 fokusira traku (e2e probe `toolbar`). |
| r.487 Opis alata (tbTip) | nedostaje | postoji | ToolbarBehaviour.tsx:12 (uvoz tool-tip); EditorToolbarHost.tsx:45; StudentToolbar.tsx:410 | Opisi su montirani kroz ToolbarWithBehaviour. Ponašanje na tipkovnici i držanje nije provjereno u pregledniku. |
| r.489 Kontekstni gumb #tbCtx | nedostaje | postoji | ToolbarBehaviour.tsx:9,222 (context button u ToolbarWithBehaviour) | Gumb se crta u montiranoj traci. |
| r.490 Umetni ▾ | odstupa | postoji | StudentToolbar.tsx:244-260 | Redoslijed prati prototip (INSERT_ORDER); stavke koje host ne može umetnuti su onemogućene uz razlog (tablica i inačica čekaju spremanje sheme v4, vidi B88). |
| r.492 Uredi ▾ | odstupa | postoji | StudentToolbar.tsx (Uredi izbornik) | Usporedeno s toolbar2.js menu-edit: Pretvori u citat i fusnotu, Odloži, Poruka sebi, Sljedeća i Prethodna promjena (onemogućeno s razlogom), Diktiraj i Povijest su u izborniku. |
| r.494 Prikaz ▾ | odstupa | postoji | packages/app/src/host/editor/toolbar/view-menu.ts; StudentToolbar.tsx:460-461,564-565 | Stranice, Pravopis (viewSpelling) i Sljedeća pravopisna pogreška (spellingNext) su u izborniku; PENDING_VIEWS je samo viewDiff (onemogućen s razlogom). |
| r.495 Izvezi ▾ | odstupa | postoji | StudentToolbar.tsx exportMenuItems | Redoslijed kao u prototipu: Word (.docx), Pregled ispisa, kopiranje teksta. Natpis je "Stavi tekst rada u međuspremnik" (editorCommandsHr.exportCopy), a ne prototipov "Kopiraj tekst rada": skener zabranjenih izraza dopušta kopir- samo u četiri teksta iz §5. Natpis se ne mijenja. Poznata razlika. |
| r.496 Više ▾ | nedostaje | postoji | ToolbarBehaviour.tsx:100,194,222 (Više i onBar); EditorToolbarHost.tsx:45 | Izbornik Više postoji. |
| r.497 Prilagodi alatnu traku | nedostaje | postoji | ToolbarBehaviour.tsx:100-125 (dijalog: izgled, redoslijed, traka/Više); StudentToolbar.tsx:410-411 | Dijalog Prilagodi postoji. |
| r.498 Posebni znak | odstupa | postoji | toolbar-menu.ts SPECIAL_CHARS | Popis od 28 znakova jednak je prototipu (CH), uz nbsp i nedavno korištene. |
| r.499 Oznake (zastavica odlomka) | nedostaje | postoji | StudentToolbar.tsx:429-430 (ToolbarBookmarks) | ED-102: označi odlomak, popis, skok, uklanjanje. Pohrana je u pregledniku. |
| r.500 Pošalji mentoru | odstupa | postoji | review-model.ts:39,47-50 (LIVE_PORT.send); ReviewHost.tsx:95-104; WorkEditorPage.tsx:188 | Pošalji doradu je dostupna, port.send nije null. |
| r.501 Spremljeni komentari (menu-tpl) | odstupa | odstupa | packages/app/src/host/teacher/work/pages.tsx:241 (CommentBank) | Banka je kartica uz tekst, ne izbornik na označeni tekst. |
| r.502 Dokle sam stao | nedostaje | postoji | packages/app/src/host/editor/right/MentorMount.tsx:214; host/editor/mentor/messages.hr.ts:132-139; panels.dom.test.ts:102 | OwnPanel je montiran i nije prikazan nakon predaje; mjesto se čita s `work.sealed-self-note.get`. |
| r.503 Samo promjene / promjene riječ po riječ | odstupa | postoji | packages/app/src/host/teacher/changes-since-review/ChangesSinceReview.tsx (nextChange); messages.hr.ts; card.test.ts; teacher/work/pages.tsx:248 | „Samo promjene” skriva neizmijenjene blokove, „Sljedeća promjena” pomiče fokus (kruži). Samo klijent. Prigušivanje je zamijenjeno skrivanjem, pa nije doslovno kao u prototipu. |
| r.505 Mobilni „Više” | nedostaje | postoji | StudentToolbar.tsx:508 (MobileQuickBar); ToolbarBehaviour.tsx:194 | Mobilna traka i Više postoje. |
| r.506 Navod (popover) | odstupa | postoji | packages/app/src/host/editor/sources-mention/SourcesMention.tsx:98-115 | `@` s izvorima je montiran; „Zadnje korišteni” sada postoji (sources-mention/recent-sources.ts, po radu na uređaju, za više od tri izvora). |
| r.508 Balončić #selBub | odstupa | odstupa | packages/app/src/host/editor/comments/CommentsPanel.tsx:96-105 | Komentar iz kartice, bez balončića. |
| r.509 Mobilna traka #mbar | nedostaje | postoji | StudentToolbar.tsx:508 (MobileQuickBar, `hide=HIDDEN_QUICK_TOOLS`) | Brzi alati su montirani. Vidljivost u pregledniku nije provjerena. |
| r.510 Naredbena paleta Ctrl+K | odstupa | postoji | src/components/editor/commands/palette.ts | Paleta je montirana i sadržaj je uspoređen redak po redak (vidi r.511). |
| r.511 Palete: sadržaj naredbi | odstupa | postoji | src/components/editor/commands/palette.ts; toolbar/palette-request.ts | Sve naredbe prototipa rade: Sadržaj na listu, Diktiraj, Sljedeća i Prethodna promjena idu kroz zahtjev koji alatna traka sluša dok ih može izvesti (inače su isključene); komentari kroz comment-step; Pravopis kroz active-spelling. |
| r.512 Prečaci (Ctrl+/ popis) | postoji | postoji | src/components/editor/commands/shortcut-definitions.ts (citePage, rightClick); packages/app/e2e/shortcut-list.spec.ts | Dodani retci „:14 pa razmak” i „desni klik”, svaki s e2e probom (probe nisu pokrenute u ovom koraku). |
| r.513 Prvi koraci (tbOnb) | odstupa | postoji | packages/ui/src/components/onboarding/messages.hr.ts:12-19; StudentToolbar.tsx:584 | Koraci i tekst obavijesti kao prototip (features.js:434). |
| r.514 Veličina teksta (S.tz) | nedostaje | postoji | StudentToolbar.tsx:76 (uvoz text-size), 211 (`zoomPercent`/`stepZoom`) | Veličina teksta je u Prikazu. Ponašanje nije provjereno u pregledniku. |
| r.516 Struktura rada Ctrl+\ | odstupa | postoji | structure-rail.ts:24 (event.key backslash ili code Backslash); live.txt:758 | Ctrl+\ je vezan preko structure-rail. Prijašnji grep je promašio. |
| r.519 Razine oznaka u tekstu | odstupa | odstupa | packages/app/src/host/editor/marks/Marks.module.css:1-3; MarksHost.tsx (CLASS, levelNames); hints/HintsHost.tsx (adviceRanges); marks-model.ts (advicePlaces) | Razine 1 i 2 crtaju se kao prije. Razina 3 (savjet: „Tvrdnja traži izvor”, „Duga rečenica”) crta se u tekstu i ulazi u „Na ovom mjestu”, uz natuknicu „Savjet” u legendi. Razina 4 („Zalijepljeni tekst”, „Tekst iz pomoćnika”) nije crtana, čeka C-13. |
| r.522 Popover Privatna bilješka | nedostaje | čeka Poslužitelja | packages/app/src/host/editor/marks/messages.hr.ts:85-87 (unavailable.note) | Čeka Poslužitelja: privatna bilješka uz tekst nema rute ni polja u dokumentu (Q-6), pa se ni oznaka ni popover ne crtaju. |
| r.523 Kartica komentara #t2card | nedostaje | postoji | packages/app/src/host/editor/comments/CommentCard.tsx:31-72 (CommentCard), 74 (CommentCardHost); comment-card.ts:27 (cardFits); student/WorkEditorPage.tsx:279; marks/MarksHost.tsx:34-36; testovi comment-card.dom.test.ts, comment-card-host.dom.test.ts | Do 1050 px klik na komentar u tekstu otvara karticu (autor, vrsta, n od m, zadnja dva odgovora, ‹ ›, Odgovori, Riješi ili Ponovno otvori, Esc zatvara); šire otvara grupu Komentari. Raniji redak je bio zastario. |
| r.524 Popoveri plain-cite | odstupa | postoji | packages/app/src/host/editor/marks/MarksHost.tsx (newSource, onNewSource); marks/plain-source.ts (author, year); sources-mention/new-source-request.ts, SourcesMention.tsx; src/components/editor/sources/quick-source/QuickSource.tsx (prefill) | Tekstovi jednaki prototipu (text2.js plainPop). „Dodaj novi izvor…” otvara dijalog Brzi izvor s upisanim autorom i godinom, uz pomoćni redak „autor, godina”; navod se označi pa „Dodaj i navedi” stavlja novi izvor na njegovo mjesto. |
| r.525 Popoveri rupe | odstupa | postoji | packages/app/src/host/editor/marks/MarksHost.tsx (MarkActions, HoleNoteFields); marks/hole-source.ts (holeSourceGroups); marks/hole-note.ts | Skupina „Zadnje korišteni” (do tri: zadnji navedeni na uređaju, pa navodi prije rupe) i „Svi izvori (n)” za ostale. „Za provjeru” ima polja „Što treba provjeriti” i „Gdje”, „Spremi bilješku” i „Otvori poveznicu” (samo http/https). Bilješka se čuva na uređaju po radu, kao u prototipu (S.holeN, bez poslužitelja); ako pohrana ne radi, kaže „Bilješka uz mjesto još nije dostupna.” |
| r.527 Rub lista (#t2gut) | odstupa | postoji | MarksHost.tsx:226,235 (gutter, data-gutter, gutterDots) | Rub lista s točkama se crta. |
| r.528 Čisti tekst (Ctrl+Alt+H) | nedostaje | postoji | packages/app/src/host/editor/toolbar/view-menu.ts:43; StudentToolbar.tsx:333 | Stavka u Prikazu i prečac Ctrl+Alt+H (shortcut-definitions cleanText; e2e probe). |
| r.529 Dijalog slanja mentoru | odstupa | postoji | ReviewHost.tsx:102-104 (SendRevisionDialog); review-model.ts:47-50 | Dijalog se montira jer LIVE_PORT.send postoji. |
| r.537 Dodaci (Formule, Kod, Stil citiranja) | odstupa | postoji | StudentToolbar.tsx:24,247,299,393,481 (formula, codeBlock, citationSettings) | Dodaci su u traci. CitationSettingsDialog nije montiran, ali EditorCitationSettings jest. |
| r.541 Izbornik na desni klik | nedostaje | postoji | selection-bubble/TextMenu.tsx:53 (contextmenu); WorkEditorPage.tsx:177 | Izbornik teksta na desni klik postoji. Raniji grep je tražio samo onContextMenu. |
| r.550 @ navod, / naredbe | odstupa | postoji | SourcesMention.tsx:14,52,113 (@ i / izbornici, useSlashCommands) | @ i / izbornici postoje. |
| r.551 Alt+↑/↓ rečenica, Alt+Shift+↑/↓ poglavlje, Ctrl+Alt+M | nedostaje | postoji | packages/editor-core/src/outline/sentence-move.ts:184 (Alt-ArrowUp); src/components/editor/LocalDocument.tsx:429 (ChapterMove, SentenceMove); StudentToolbar.tsx:350 (ED-93, Ctrl+Alt+M) | Sva tri prečaca su vezana. Ponašanje u pregledniku nije provjereno. |
| r.553 Unutarnje stanje U.* | nedostaje | odstupa (po dizajnu) | grep: nema pogodaka | U.* je unutarnje stanje prototipa, ne element sučelja; proizvod drži isto u React stanju i pohrani, a vidljive funkcije imaju svoje retke. |
| r.554 Dvoklik-potvrda | odstupa | odstupa | packages/app/src/host/editor/assist/AssistCards.tsx:139-142; assist/messages.hr.ts:170; sources-mention/messages.hr.ts:34 | Potvrda drugim klikom postoji za „Predloži raspodjelu opsega” (4 s, isti tekst kao prototip) i za uklanjanje citiranog izvora. „Novi prazan rad” je odsutan, vidi C-19. |
| r.556 Predano: stanja | odstupa | postoji | packages/app/src/host/student/submission/SubmittedWork.tsx; WorkEditorPage.tsx (sheetBody) | Traka „Samo za čitanje: rad je predan.” i tekst predane revizije; kad čitanje padne: „Čeka Poslužitelja: predani tekst se ne može pročitati.” |
| r.561 Student: Marker, Numerirani popis, Umetni, Uredi | odstupa | postoji | StudentToolbar.tsx | Marker, Numerirani popis, Umetni (Navod, Novi izvor, Tablica, Slika, Fusnota, Za provjeru, Fraza, Inačica, Dijelovi rada) i Uredi su istim redom kao u prototipu. |
| r.562 Student: Navodi i izvori | odstupa | postoji | SourcesMention.tsx:85,109-114; StudentToolbar.tsx:247 (cite, newSource) | Navodi i izvori dostupni. |
| r.563 Student: Mentor | odstupa | postoji | MentorMount.tsx:16,198-200 (MentorCard, ConsultPanel, OwnPanel); WorkEditorPage.tsx:185 | MentorCard i ConsultPanel su montirani preko MentorMount. |
| r.564 Student: Predaja | odstupa | postoji | EditorPageWork.tsx:259-281; WorkEditorPage.tsx:236-265 (predano) | Predaja i predani okvir postoje. |
| r.565 Nastavnik: Komentari | odstupa | čeka Poslužitelja | packages/app/src/host/teacher/comments/TeacherCommentsPanel.tsx:128-156 | Vrsta komentara: nedostaje polje `kind` na `work.comment-drafts.post` i na objavljenom komentaru. Privatne bilješke: `mentorship.notes.get/post` postoje po mentorstvu (host/teacher/mentorships, MentorNotes); za panel nedostaje bilješka po `documentId` ili mentorship id u panelu. |
| r.566 Nastavnik: Tok rada, kriteriji | odstupa | postoji | packages/app/src/host/editor/work/consult/ConsultCriteria.tsx:65; ConsultPanel.tsx:38; MentorMount.tsx:198 | Grupa kriterija kaže „Čeka Poslužitelja: nastavnikovi kriteriji se ne mogu pročitati.” kad poslužitelj ne daje kriterije (`waitingServer`). Test: StudentCriteria.dom.test.ts. |
| r.569 Obje uloge: Traži, Prikaz, Izvezi, Naredbe, Povijest… | odstupa | postoji | LeftSectionsHost.tsx:518 (HistorySection); palette.ts:66-67; StudentToolbar.tsx:152 | Povijest, izvoz i naredbe postoje. |
| r.571 NOVO Sadržaj na listu | odstupa | postoji | WorkEditorPage.tsx:64,207 (SheetToc); StudentToolbar.tsx:338,490 (viewToc) | SheetToc je montiran. |
| r.575 NOVO Umetni > Novi izvor | odstupa | postoji | StudentToolbar.tsx:247 (newSource); SourcesMention.tsx:85,109-114 | Novi izvor u Umetni postoji. |
| r.576 NOVO Pretvori > Označeno u fusnotu | nedostaje | postoji | StudentToolbar.tsx:382,455-456 (toFootnote, selectionToFootnote) | Naredba postoji. |
| r.577 NOVO Uredi > Odloži | nedostaje | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:528 (DraftPanelHost u dijalogu „Struktura”); view-menu.ts:42 | DraftPanelHost je montiran kroz Prikaz > Struktura rada. |
| r.578 NOVO Uz pisanje: Oblik rečenica, Poruka sebi, Rečenica gore/dolje | nedostaje | postoji | StudentToolbar.tsx (Uredi); sentence/sentence-menu.ts | Uredi nudi Oblik rečenica (otvara Pregled, oblik), Rečenica gore i dolje (sentenceUp, sentenceDown) i Poruku sebi. |
| r.579 NOVO Uz pisanje: Čitaj naglas | postoji | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx (Uredi: read, read-pause, read-selection, read-work) | Čitaj naglas je u izborniku Uredi kao u prototipu i na traci. |
| r.580 NOVO Uz pisanje: Diktiraj | nedostaje | postoji | StudentToolbar.tsx:476 (SpeechControls) | Diktiranje je montirano. |
| r.582 NOVO Umetni > Fraza i Inačica | nedostaje | čeka Poslužitelja | StudentToolbar.tsx:344-345 (/fraza otvara Frazu) | Fraza radi. Inačica odlomka je u Umetni, onemogućena uz razlog dok Poslužitelj ne sprema shemu v4. |
| r.583 NOVO Prikaz > Pomoć u tekstu | odstupa | postoji | packages/app/src/host/editor/toolbar/StudentToolbar.tsx:556, 584 | Prikaz ima Pomoć u tekstu i Prvi koraci. |
| ED-CIJELI isticanje i ponavljanja | nedostaje | postoji | right/PregledGroup.tsx:316 (Ponavljanja: počeci rečenica, najčešće riječi, „pokaži u tekstu”); marks/page-estimate.ts (procjena stranica u rubu) | Isticanje dugih rečenica kroz hints, ponavljanja kroz Pregled; nova ugradnja nije bila potrebna. |
| ED-CIJELI prikaz stranica | nedostaje | postoji | paged/PagedSheet.tsx (montiran u StudentToolbar.tsx:618); paged/paged-plugin.ts; PageFormatDialog | Prikaz po stranicama je montiran. |
| r.586 NOVO Obavijest o podudaranju | odstupa | odstupa | packages/app/src/host/editor/assistant-match-notice/AssistantMatchNoticeHost.tsx:20-60 (commit 085c127c) | Jedna obavijest umjesto oznake u tekstu. |
| r.587 NOVO Komentar uz označeni tekst | odstupa | postoji | StudentToolbar.tsx:350 (ED-93, Ctrl+Alt+M), 415 (Komentar na traci); comments/CommentsPanel.tsx:96-105 | Komentar uz označeni tekst: Ctrl+Alt+M, gumb, mjehur, desni klik i paleta; balončić u marginu nije potreban (mjehur odabira ga zamjenjuje). |

## Brojke (67 redaka)

(Brojke ovog odjeljka su iz prvog prolaza; trenutno stanje je u tablici Zbroj na vrhu, brojeno skriptom.)

| postoji | odstupa | nedostaje | regresija | neprovjereno |
|---|---|---|---|---|
| 28 | 26 | 5 | 0 | 9 |

## Spot-check 5 redaka „postoji”

| redak | dokaz | rezultat |
|---|---|---|
| r.488 aria-pressed | packages/ui/src/components/editor-toolbar/EditorToolbar.tsx:93 | postoji |
| r.557 Bez mreže | src/components/editor/help/EditorNotices.tsx:13,31 | postoji |
| r.559 Druga kartica | packages/editor-core/src/sync/labels.ts:92 | postoji |
| r.515 Način fokusa | src/components/editor/layout-prefs/focus-mode.ts (datoteka postoji) | postoji (samo na razini datoteke) |
| r.517 Traženje (FindRow) | src/components/editor/find/FindRow.tsx (datoteka postoji) | postoji (samo na razini datoteke) |

Regresija nije potvrđena ni u jednom spot-check retku.

