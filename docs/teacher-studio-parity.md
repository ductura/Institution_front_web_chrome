# Nastavnički pregled i Ductura Studio 60

Usporedba izvora od 13. prosinca 2026. obuhvaća stanje aplikacije na [05253b5](https://github.com/ductura/Institution_front_web_chrome/commit/05253b5) prije izmjena nastavničkog pregleda. Popis u prilogu i datoteka `60-funkcija.md` iz ZIP-a jednaki su bajt po bajt. Opisuju 60 radnji u 49 prikaza za obje uloge.

## Podudarnost paketa

Na [glavnoj grani organizacijskog repozitorija](https://github.com/ductura/.github/tree/3fef9be0175d3da8fe34e6f4a755dde991e60fba/prototipovi/nastavnik) nalaze se dva starija HTML prototipa. [PR #191](https://github.com/ductura/.github/pull/191) sadrži [popis kontrolnih zbrojeva V2.1](https://github.com/ductura/.github/blob/33e9a8d9fb998367a49a8fcbe84136fa88ad11ea/prototipovi/editor-nastavnik-v21/SHA256SUMS.txt), ali u toj grani nema same mape `editor-nastavnik-v21/dist`.

| Usporedba s kontrolnim zbrojevima V2.1 | Nalaz za `Nastavnik/dist` u ZIP-u |
| --- | --- |
| Isti sadržaj | 13 datoteka, uključujući osnovne stilove, fontove, ogledni tekst, `ui.js`, `review.js` i radionicu |
| Različit sadržaj | `index.html` i `main.js` |
| Dodatno u ZIP-u | 40 datoteka u podmapi `studio` |

SHA-256 za `Ductura_Studio_60_Claude_Code.zip` iznosi `c7cf17b4067853ee8a86651f0495eca0f4c4c03b88e66ef816c9c8dc3b6fec31`.

## Kako čitati usporedbu

Za 43 radnje pronađen je dio postupka, za 16 traženi postupak nije potvrđen, a u jednoj se podudara opisani korak studentske vježbe (br. 22). To nije procjena postotka dovršenosti nastavničkog pregleda.

**Ista radnja** znači da kod pokriva opisani korak u navedenoj ulozi. **Djelomično** označava srodan postupak s navedenom razlikom. **Nepotvrđeno** znači da u pregledanom kodu nema dovoljno dokaza za opisani korak. Poveznice otvaraju datoteke na početnoj reviziji. Nalazi se temelje na čitanju koda i ne potvrđuju vizualnu jednakost ni ponašanje dvaju prijavljenih korisnika na poslužitelju.

U ZIP-u zamjena uloge služi isprobavanju na istom uređaju. U aplikaciji [nastavnički pregled](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/work/pages.tsx) provjerava pristup i čita odabrani rad. Zajednička pohrana iz oglednog primjera ne smije zamijeniti te provjere.

### Rad i izvori

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 1 | Karta argumenata | Djelomično | Pitanje rada i hipoteze. Nije potvrđena karta veza tvrdnji s dokazima. [ThreadAndWizard](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/assist/ThreadAndWizard.tsx) |
| 2 | Izvor uz tekst | Djelomično | Čitanje PDF-a i spremanje citata sa stranicom. Nije potvrđen povratak mentora na označeno područje. [PdfReaderHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/pdf-reader/PdfReaderHost.tsx) |
| 3 | Povezane vrijednosti | Nepotvrđeno | Veza ćelije s navodom u radu i potvrda promjene. |
| 4 | Raspored poglavlja | Djelomično | Premještanje poglavlja u nacrtu. Nije potvrđen zaseban mentorski prijedlog rasporeda. [TableOfContentsHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/toc/TableOfContentsHost.tsx) |
| 5 | Pojmovnik | Djelomično | Pojmovi i kratice s objašnjenjem. Nisu potvrđeni prijevod i zaseban nastavnički popis. [DraftPanelHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/draft-panel/DraftPanelHost.tsx) |
| 6 | Pojmovnik | Djelomično | Provjera različitih zapisa. Nije potvrđena pretraga prema vlastitim oblicima pojma. [pregled-tools](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/right/pregled-tools.ts) |
| 7 | Nastavi na uređaju | Nepotvrđeno | Prijenos odlomka u JSON-u i otvaranje zasebne kopije na drugom uređaju. |
| 8 | Usporedno čitanje | Djelomično | Usporedba kraja i početka susjednih poglavlja. Nije potvrđeno povezano pomicanje proizvoljnog para. [pregled-tools](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/right/pregled-tools.ts) |
| 9 | Popisi i numeriranje | Djelomično | Numerirani popisi slika, tablica i ispisa. Nije potvrđen isti izvoz s formulama. [SheetToc](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/toc/SheetToc.tsx) |
| 10 | Uloga odlomka | Djelomično | Uloge poglavlja. Nije potvrđeno označavanje pojedinih odlomaka prema ulozi. [advice](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/assist/advice.ts) |

### Procjena i dorada

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 11 | Kriteriji i procjene | Djelomično | Izrada kriterija. Nije potvrđena veza pojedinog kriterija s više odlomaka. [RubricField](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/rubric/RubricField.tsx) |
| 12 | Kriteriji i procjene | Nepotvrđeno | Čitanje samo odlomaka povezanih s odabranim kriterijem. |
| 13 | Slijepi pregled | Nepotvrđeno | Nastavničko čitanje sa skrivenim identitetom uz objavu osvrta. Vršnjačka recenzija ima druge sudionike. |
| 14 | Smjernice za doradu | Djelomično | Uputa i rok dorade. Nije potvrđeno postupno otkrivanje koraka. [RevisionSection](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/revision/RevisionSection.tsx) |
| 15 | Smjernice za doradu | Nepotvrđeno | Primjena iste smjernice na drugom odlomku uz obrazloženje. |
| 16 | Glasovna bilješka | Djelomično | Diktiranje u tekst komentara. Nije potvrđeno dijeljenje zvučnog zapisa. [CommentsPanel](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/comments/CommentsPanel.tsx) |
| 17 | Bilješka rukom | Nepotvrđeno | Rukopisna oznaka sa sačuvanim prikazom odlomka. |
| 18 | Mjerila i primjeri | Djelomično | Preuzimanje kriterija iz drugog zadatka i prikaz studentu. Dodjela zasebnom radu nije potvrđena. [RubricTake](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/rubric/RubricTake.tsx) · [RubricCard](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/student/rubric/RubricCard.tsx) |
| 19 | Mjerila i primjeri | Nepotvrđeno | Obrazloženi primjer pridružen pojedinom kriteriju. |
| 20 | Priprema za pregled | Djelomično | Pregled i zahtjev za doradu. Nije potvrđen isti kontrolni popis spremnosti. [MentorCard](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/mentor/MentorCard.tsx) · [RevisionSection](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/revision/RevisionSection.tsx) |

### Obrana, suradnja i podaci

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 21 | Proba obrane | Djelomično | Studentska vježba s mjeračem vremena i odgovorom na uređaju. Slanje mentoru nije potvrđeno. [DefensePanel](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/mentor/DefensePanel.tsx) |
| 22 | Proba obrane | Ista radnja | Ista radnja u studentskoj vježbi. Prvotni odgovor i odgovor na novu pretpostavku prikazani su odvojeno. [DefensePanel](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/mentor/DefensePanel.tsx) |
| 23 | Kriteriji i procjene | Djelomično | Procjena nastavnika po kriteriju. Nije potvrđeno otkrivanje nakon dviju neovisnih potvrda. [RubricMarks](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/work/rubric/RubricMarks.tsx) |
| 24 | Hipoteze | Djelomično | Pregled pojavljivanja hipoteza u poglavljima. Nije potvrđena prijava s revizijama. [ThreadAndWizard](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/assist/ThreadAndWizard.tsx) |
| 25 | Dva mentora | Nepotvrđeno | Usuglašavanje dvaju mentorskih savjeta uz isti odlomak. |
| 26 | Vršnjački pregled | Djelomično | Dodjela i anonimna recenzija. Nije potvrđeno vraćanje osvrta na doradu prije odgovora autora. [OverviewPanel](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/peer-review/OverviewPanel.tsx) · [ReviewPage](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/student/peer-review/ReviewPage.tsx) |
| 27 | Dosljednost rada | Djelomično | Provjera dosljednosti, brojeva bez izvora i nastavnički nalazi. Nije potvrđena ista usporedba uvoda i zaključka. [pregled-tools](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/right/pregled-tools.ts) · [model](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/work/text-checks/model.ts) |
| 28 | Podaci i dokazi | Djelomično | Uvoz CSV-a za analizu. Nije potvrđena veza ćelije s brojem u odlomku. [parse-csv](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/analysis/dataset/parse-csv.ts) |
| 29 | Ploča za konzultacije | Nepotvrđeno | Zajednička ploča s karticama, crtanjem i izvozom u SVG. |
| 30 | Portfelj napretka | Djelomično | Izvoz predanih radova za portfelj. Nije potvrđeno mentorovo komentiranje odabranih osvrta. [PortfolioExport](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/student/portfolio/PortfolioExport.tsx) |

### Pisanje i provjera tvrdnji

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 31 | Dvije verzije | Djelomično | Usporedba poslanih verzija. Nisu potvrđene inačice A i B pojedinog poglavlja uz potvrdu autora. [Compare](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/n11/Compare.tsx) |
| 32 | Pitanja iz uvoda | Djelomično | Provjera povratka na pitanje rada. Nije potvrđena veza triju odabranih mjesta i filtar otvorenih pitanja. [advice](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/assist/advice.ts) |
| 33 | Bez ovog izvora | Nepotvrđeno | Privremeno isključivanje izvora s prikazom posredne i izravne potpore. |
| 34 | Živi izračuni | Djelomično | Formule i nastavnički pregled tablice. Nije potvrđena usporedba rezultata s navodom u tekstu. [FormulaBar](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/sheet/FormulaBar.tsx) · [SheetReview](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/work/sheet/SheetReview.tsx) |
| 35 | Sažetak na dva jezika | Djelomično | Provjere obaju sažetaka. Nije potvrđena usporedba brojeva, imena i izraza između jezika. [rehearsal-model](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/src/components/editor/submission-rehearsal/rehearsal-model.ts) |
| 36 | Polica odlomaka | Djelomično | Odlaganje i vraćanje teksta na položaj kursora. Nije potvrđena zaštita komentiranog odlomka pri premještanju. [SelectionBubbleHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/selection-bubble/SelectionBubbleHost.tsx) · [left-insert](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/left/left-insert.ts) |

### Mentorstvo

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 37 | Prvo metodologija | Nepotvrđeno | Procjena metode prije otkrivanja rezultata za određenu verziju. |
| 38 | Što smo razumjeli? | Nepotvrđeno | Dvije neovisno potvrđene interpretacije istog odlomka i zajednička bilješka. |
| 39 | Uputa za grupu | Djelomično | Pregled i stvarna objava grupi. Povlačenje i studentsko označavanje dovršenih koraka nisu potvrđeni. [CourseAnnouncements](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/n04/announcements/CourseAnnouncements.tsx) |
| 40 | Perspektive čitanja | Djelomično | Privatne mentorske bilješke. Nije potvrđen odabir aspekta čitanja i dijeljenje uz odlomak. [MentorNotes](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/mentorships/MentorNotes.tsx) |
| 41 | Smjerovi dorade | Nepotvrđeno | Odabir između više smjerova dorade uz studentovo obrazloženje. |
| 42 | Praćenje dogovora | Djelomično | Dogovoreni zadaci i promjene od pregleda. Nije potvrđena veza pojedinog dogovora s obje inačice ulomka. [AgreedTasks](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/mentorships/AgreedTasks.tsx) · [ChangesSinceReview](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/changes-since-review/ChangesSinceReview.tsx) |

### Literatura i istraživanje

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 43 | Matrica literature | Djelomično | Bilješke o izvorima. Nije potvrđena usporedna matrica s izvozom u CSV. [SourceNotebookHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/source-notebook/SourceNotebookHost.tsx) |
| 44 | Odnosi među izvorima | Nepotvrđeno | Obrazloženi odnos dvaju izvora. |
| 45 | Kontekst citata | Djelomično | Provjera navoda i stranica PDF-a. Nije potvrđen zajednički prikaz okolnih rečenica uz odlomak. [QuoteReviewCard](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/stem/QuoteReviewCard.tsx) · [PdfReaderHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/pdf-reader/PdfReaderHost.tsx) |
| 46 | Dnevnik odluka | Nepotvrđeno | Dijeljenje obrazloženih istraživačkih odluka. |
| 47 | Ponovi istraživanje | Djelomično | Ponovni izračun analize na odabranom skupu. Nije potvrđeno praćenje razlika po koracima postupka. [AnalysisPage](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/analysis/AnalysisPage.tsx) |
| 48 | Podrijetlo grafikona | Djelomično | Izrada niza vrijednosti grafikona iz tablice. Nije potvrđen povratak s filtrirane vrijednosti na izvorne ćelije. [table-chart](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/table/table-chart.ts) |

### Čitanje i rad na uređajima

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 49 | Pisanje i fokus | Djelomično | Skrivanje bočnih ploča. Nije potvrđeno kretanje po istaknutim rečenicama. [focus-mode](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/src/components/editor/layout-prefs/focus-mode.ts) |
| 50 | Prostorni pregled | Djelomično | Preslagivanje poglavlja tipkama. Nije potvrđen prostorni prikaz minijatura. [TableOfContentsHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/toc/TableOfContentsHost.tsx) |
| 51 | Radni stol | Djelomično | Postavke ploča. Nije potvrđen raspored kartica teksta, podataka, izvora i bilježaka po ulozi. [PanelSettings](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/src/components/editor/layout-prefs/PanelSettings.tsx) |
| 52 | Pisanje i fokus | Djelomično | Radnje uz odabir i kontekstni izbornik. Nije potvrđen kružni izbornik na dugi pritisak. [SelectionBubbleHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/selection-bubble/SelectionBubbleHost.tsx) |
| 53 | Pisanje i fokus | Djelomično | Mobilna traka iznad tipkovnice. Nije potvrđena promjena skupa radnji prema naslovu, tablici i odlomku. [quick-tools](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/toolbar/quick-tools.ts) |
| 54 | Pisanje i fokus | Djelomično | Studentski podsjetnik i nastavak u poglavlju. Nije potvrđen zaseban podsjetnik mentora. [AssistCards](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/assist/AssistCards.tsx) |

### Obrana i završetak rada

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 55 | Obrana uživo | Djelomično | Slanje poziva s pitanjima. Nije potvrđena obrana uživo između kartica. [InterviewPage](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/interview/InterviewPage.tsx) |
| 56 | Obrana uživo | Djelomično | Studentovo objašnjenje uz pitanje. Nije potvrđena predaja točnog raspona rečenice kao dokaza. [StudentInterview](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/student/interview/StudentInterview.tsx) |
| 57 | Obrana uživo | Nepotvrđeno | Mentorov zahtjev za suprotan stav tijekom obrane i zaključivanje obrane. |
| 58 | Prezentacija rada | Djelomično | Izrada i pregled slajdova. Nije potvrđena veza pitanja na slajdu s izvornim odlomkom. [SlideEditor](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/slides/editor/SlideEditor.tsx) · [SlidesReview](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/slides/SlidesReview.tsx) |
| 59 | Proba predaje | Djelomično | Proba bez predaje s pregledom dijelova i provjera. Nije potvrđena ista procjena prijeloma. [SubmissionRehearsal](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/src/components/editor/submission-rehearsal/SubmissionRehearsal.tsx) |
| 60 | Putovnica rada | Djelomično | Etape, verzije i prenosivi zapis. Nije potvrđen zajednički sažetak odluka kao u Studiju. [WorkMilestones](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/work-milestones/WorkMilestones.tsx) · [PortableRecord](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/student/portable-record/PortableRecord.tsx) |

## Snimke nakon izmjene

Na ruti `/aplikacija/nastavnik/rad/[id]` korišten je izmišljeni rad iz paketa u testnom odgovoru aplikaciji. Broj i datum predaje dolaze iz testne potvrde aplikacije. Primjer ima pet komentara i nema zabilježenih sesija. U stvarnom pregledu prikazuje se sadržaj otvorenog rada. Snimke su iz Chromiuma, na hrvatskom, uz visinu prozora od 900 px.

| Prikaz | Računalo | Mobitel |
| --- | --- | --- |
| Referenca iz ZIP-a | [1440](design/teacher-studio/ref1440.png) | [400](design/teacher-studio/ref400.png) |
| Grafitni okvir i bijeli list | [1440](design/teacher-studio/teacher1440.png) | [400](design/teacher-studio/teacher400.png) |
| Svijetli okvir i tamni list | [1440](design/teacher-studio/light1440.png) | [400](design/teacher-studio/light400.png) |
| Studio s alatima aplikacije | [1440](design/teacher-studio/studio1440.png) | [400](design/teacher-studio/studio400.png) |

U ovoj izmjeni Studio povezuje 17 odredišta za predani rad, od kojih je 15 dostupno i prije predaje. Plan prikazuje otvorene komentare i vodi do postojećeg zahtjeva za doradu. Prikaz studenta samo skriva nastavničke ploče. Testni prikaz ne mijenja korisničku ulogu, ne objavljuje plan i ne preuzima lokalnu pohranu primjera. Usporedba verzija i reprodukcija i dalje vode na postojeće zaslone aplikacije.
