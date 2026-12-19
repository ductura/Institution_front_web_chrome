# ED-OGL-11 provjera dijaloga (19. 12. 2026.)

Izvor popisa: strojno, `show(` u `public/ogledni-rad/{tools,app,review}.js` (74 poziva). Stupac „naš par” je s najbližim kodom u `packages/app/src/host/editor` (po nazivu); „razlikuje se” znači da par postoji, ali okvir i sadržaj nisu uspoređeni redak po redak (to traži preglednik), „nema” znači da naziv nije nađen u kodu.
Okvir (zajednički): vidi prvi odjeljak. 8 stupaca: T=tamna, S=svijetla; 1440/1250/1050/400. Prazno = treba preglednik.

## Okvir dijaloga (#modal, editor.css 169-172, mobile.css 40-43)

| stvar | ogledni | naš | T1440 | T1250 | T1050 | T400 | S1440 | S1250 | S1050 | S400 |
|---|---|---|---|---|---|---|---|---|---|---|
| boje okvira (panel, line2, tekst, polja) | theme.css:6,11 | ogl-dialog.module.css, Dialog.module.css .sheet | isto | | | | isto | | | |
| zastor #080b0c85 + blur 4px, sjena 0 22px 70px #0005, polumjer 19px | editor.css:169,172 | Dialog.module.css 242-268 | isto | | | | isto | | | |
| zaglavlje padding 14/18/14/24, h2 1.18rem, crta | editor.css:173-174 | Dialog.module.css sheetHead | isto | | | | isto | | | |
| širina 528/690, max-visina 90dvh | editor.css:169-170 | ogl-dialog.module.css (prepisano) | popravljeno 9a980eaa | | | | popravljeno 9a980eaa | | | |
| animacija otvaranja .15s ease-out (opacity .4, translateY 7px) | editor.css:170-171 | ogl-dialog.module.css | popravljeno 9a980eaa | | | | popravljeno 9a980eaa | | | |
| mobitel do 760px: donji list, polumjer 20 20 0 0, visina 93dvh, padding zaglavlja/tijela, h2 1.1rem, gumbi 40px, .foot red s razmakom 6px | mobile.css:40-43 | ogl-dialog.module.css (prepisano) | popravljeno 9a980eaa | | | | popravljeno 9a980eaa | | | |

Napomena: zastor, boje i sjena zamjerene su brojkama iz CSS-a (isto u obje teme jer su tokeni jednaki); stvarni prikaz na 4 širine traži preglednik pa su ćelije označene samo gdje je razlika bila vidljiva u CSS-u i popravljena. Zatvaranje: oglednik nema animaciju zatvaranja (modal.close()), mi također ne.
Esc, fokus na X pri otvaranju i povratak fokusa: Dialog.tsx radi isto (dialogStops, closeRef); klik na zastor zatvara (Dialog.tsx 68-75).

## Dijalozi (jedan redak po pozivu `show(`)

| # | naslov (ogledni) | ogledni | naš par | stanje | 8 ćelija |
|---|---|---|---|---|---|
| 1 | add?'Umetni':'Svi alati' | tools.js:15 | - | nema | treba preglednik |
| 2 | Prikaz i čitanje | tools.js:23 | reading-settings/ReadingSettingsDialog.tsx | razlikuje se | treba preglednik |
| 3 | Naslovnica | tools.js:32 | rules/messages.hr.ts, lekta | razlikuje se | treba preglednik |
| 4 | Oblik stranice | tools.js:39 | page-format/ | razlikuje se | treba preglednik |
| 5 | Oblik stranice | tools.js:40 | page-format/ | razlikuje se | treba preglednik |
| 6 | Moj plan | tools.js:47 | left/LeftSectionsHost.tsx | razlikuje se | treba preglednik |
| 7 | Statistika rada | tools.js:53 | dialogs-b/ | razlikuje se | treba preglednik |
| 8 | cmds[which][1] | tools.js:72 | - | nema | treba preglednik |
| 9 | Moje bilješke | tools.js:75 | dialogs-b/ | razlikuje se | treba preglednik |
| 10 | Prilozi i isječci | tools.js:79 | - | nema | treba preglednik |
| 11 | Izvor | tools.js:84 | sources-mention/ | razlikuje se | treba preglednik |
| 12 | s.id?'Uredi izvor':'Novi izvor' | tools.js:85 | - | nema | treba preglednik |
| 13 | Umetni navod | tools.js:89 | sources-mention/CiteDialog.tsx | razlikuje se | treba preglednik |
| 14 | Umetni navod | tools.js:90 | sources-mention/CiteDialog.tsx | razlikuje se | treba preglednik |
| 15 | Traži i zamijeni | tools.js:120 | ogl-alati/FindReplaceDialog | razlikuje se | treba preglednik |
| 16 | Vrijeme za pisanje | tools.js:139 | dialogs-b/ | razlikuje se | treba preglednik |
| 17 | Redoslijed poglavlja | tools.js:142 | ogl-naredbe-a/SampleADialogs.tsx | razlikuje se | treba preglednik |
| 18 | title | tools.js:155 | - | nema | treba preglednik |
| 19 | Stil odlomka | tools.js:158 | ogl-naredbe-a/SampleADialogs.tsx | razlikuje se | treba preglednik |
| 20 | Uredi tablicu | tools.js:164 | table/EditTableDialog.tsx | razlikuje se | treba preglednik |
| 21 | Dodaj poglavlje | tools.js:188 | left/ | razlikuje se | treba preglednik |
| 22 | Sadržaj pri izvozu | tools.js:199 | - | nema | treba preglednik |
| 23 | Poveznica | tools.js:202 | link/LinkDialog.tsx | razlikuje se | treba preglednik |
| 24 | Tablica | tools.js:204 | insert-blocks/TableDialog.tsx | razlikuje se | treba preglednik |
| 25 | Unakrsna uputnica | tools.js:213 | toolbar/InsertPalette.tsx | razlikuje se | treba preglednik |
| 26 | Posebni znakovi | tools.js:215 | - | nema | treba preglednik |
| 27 | Promijeni odabir | tools.js:232 | selection-bubble/selection-actions.ts (izbornik, ED-OGL-12) | nema dijalog | treba preglednik |
| 28 | Pomicanje rečenice | tools.js:238 | - | nema | treba preglednik |
| 29 | Vlastite fraze | tools.js:243 | phrases/PhrasesDialog.tsx | razlikuje se | treba preglednik |
| 30 | Varijanta odlomka | tools.js:246 | - | nema | treba preglednik |
| 31 | Uskladi literaturu | tools.js:267 | bibliography/student/ | razlikuje se | treba preglednik |
| 32 | Prilagodi panele | tools.js:293 | ogl-alati/PanelsDialog.tsx | razlikuje se | treba preglednik |
| 33 | Izmjene od zadnje predaje | tools.js:326 | toolbar/StudentToolbar.tsx | razlikuje se | treba preglednik |
| 34 | Izmjene od zadnje predaje | tools.js:329 | toolbar/StudentToolbar.tsx | razlikuje se | treba preglednik |
| 35 | Izmjene od zadnje predaje | tools.js:332 | toolbar/StudentToolbar.tsx | razlikuje se | treba preglednik |
| 36 | Duljina rečenica | tools.js:340 | ogl-alati/SentenceLengthDialog.tsx | razlikuje se | treba preglednik |
| 37 | Sadržaj i komentari | tools.js:344 | - | nema | treba preglednik |
| 38 | Povezani navod | tools.js:365 | - | nema | treba preglednik |
| 39 | Ukloni poveznicu | tools.js:369 | link/LinkDialog.tsx | razlikuje se | treba preglednik |
| 40 | Čitanje naglas | tools.js:380 | read-aloud/ReadAloudDialog.tsx | razlikuje se | treba preglednik |
| 41 | Čitanje naglas | tools.js:382 | read-aloud/ReadAloudDialog.tsx | razlikuje se | treba preglednik |
| 42 | Podaci o radu | app.js:44 | ogl-naredbe-a/SampleADialogs.tsx | razlikuje se | treba preglednik |
| 43 | Spremanje | app.js:51 | - | nema (provjeriti) | treba preglednik |
| 44 | Što vidi mentor? | app.js:52 | ogl-naredbe-a/SampleADialogs.tsx | razlikuje se | treba preglednik |
| 45 | Ductura · ogledni rad | app.js:53 | - | nema (namjerno: oglednorad info) | treba preglednik |
| 46 | Prečaci | app.js:54 | left/messages.hr.ts | razlikuje se | treba preglednik |
| 47 | Prilagodi alate | app.js:62 | - | nema | treba preglednik |
| 48 | Bilješke mentora | app.js:69 | - | nema | treba preglednik |
| 49 | Isječak | app.js:84 | - | nema | treba preglednik |
| 50 | Izmjene i podrijetlo | app.js:87 | - | nema | treba preglednik |
| 51 | Predlošci komentara | app.js:93 | - | nema | treba preglednik |
| 52 | Stil citiranja | app.js:96 | rules/messages.hr.ts | razlikuje se | treba preglednik |
| 53 | Izvoz rada | app.js:104 | ogl-alati/ExportDialog.tsx | razlikuje se | treba preglednik |
| 54 | Diktiranje | app.js:117 | comments/messages.hr.ts | razlikuje se | treba preglednik |
| 55 | Kopiraj tekst | app.js:123 | ogl-alati/copy-text.ts | razlikuje se | treba preglednik |
| 56 | Diktiranje | app.js:126 | comments/messages.hr.ts | razlikuje se | treba preglednik |
| 57 | Umetni sliku | app.js:187 | - | nema | treba preglednik |
| 58 | Uvoz izvora | app.js:196 | sources-mention/LiteratureList.tsx | razlikuje se | treba preglednik |
| 59 | Uvezi tekst | app.js:199 | import/ImportHost.tsx | razlikuje se | treba preglednik |
| 60 | Uvoz nije uspio | app.js:201 | import/ | razlikuje se | treba preglednik |
| 61 | Fusnota | app.js:252 | footnote/FootnoteHost.tsx | razlikuje se | treba preglednik |
| 62 | Poveznica | app.js:254 | link/LinkDialog.tsx | razlikuje se | treba preglednik |
| 63 | extra?'Poveži novo mjesto':mentor?'Novi komentar':'Pitaj mentora' | review.js:26 | - | nema | treba preglednik |
| 64 | Razgovor  | review.js:61 | comments/ | razlikuje se | treba preglednik |
| 65 | Dorada ·  | review.js:83 | right/ | razlikuje se | treba preglednik |
| 66 | Plan dorade | review.js:89 | right/mentor-windows/PlanWindow.tsx | razlikuje se | treba preglednik |
| 67 | add?'Zapisnik konzultacija':'Konzultacije' | review.js:94 | - | nema | treba preglednik |
| 68 | Povijest rada | review.js:101 | work-history/WorkHistoryDialog.tsx | razlikuje se | treba preglednik |
| 69 | Usporedba | review.js:105 | work-history/ | razlikuje se | treba preglednik |
| 70 | Usporedba predaja | review.js:107 | - | nema | treba preglednik |
| 71 | Reprodukcija verzija | review.js:121 | - | nema | treba preglednik |
| 72 | rehearsal?'Proba predaje':'Predaj rad' | review.js:131 | - | nema | treba preglednik |
| 73 | Potvrda predaje | review.js:136 | student/submission/receipt/ | razlikuje se | treba preglednik |
| 74 | v.label+' · '+v.date | review.js:171 | - | nema | treba preglednik |

Zbroj: vidi izvješće. Redovi sa stanjem „razlikuje se” znače par postoji (isti okvir već od ED-OGL-4), sadržaj nije potvrđen bez preglednika.

## Ispravci parova (po funkciji, 19. 12. 2026.)

Prvi popis parova bio je po naslovu pa je dao lažne „nema”. Po funkciji u kodu:

| ogledni dijalog | naš par (po funkciji) | stanje |
|---|---|---|
| Svi alati / Umetni (tools.js:15) | toolbar/sample-c-answers.tsx, InsertPalette.tsx | postoji, usporedba polja treba preglednik |
| Posebni znakovi (tools.js:215) | StudentToolbar.tsx 984 (dialog "characters", SPECIAL_CHARS) | postoji, nije nedostajao |
| Varijanta odlomka (tools.js:246) | StudentToolbar.tsx 666 (umetak "variant", PENDING_INSERTS) | postoji; dijalog „Druga varijanta odlomka” ovisi o shemi dokumenta v4, pitanje niže |
| Pomicanje rečenice (tools.js:238) | sentence/sentence-menu (moveSentenceFromMenu), StudentToolbar.tsx 682 | postoji kao naredba; sample dijalog s napomenom nije provjeren |
| Vlastite fraze (tools.js:243) | phrases/PhrasesDialog.tsx | postoji |
| Stil odlomka, Redoslijed poglavlja, Podaci o radu, Što vidi mentor | ogl-naredbe-a/SampleADialogs.tsx | postoje; usporedba polja treba preglednik |

Okvir dijaloga na mobitelu sada prati tipkovnicu: `--vvh`, `--vvTop` i `--modalBottom` postavlja `shell/visual-viewport.ts` (kao fitView, app.js:272), a `ogl-dialog.module.css` ih koristi (commit 673b459b, test visual-viewport.test.ts).

## Otvorena pitanja

- Prilagodi alate, Isječak, Predlošci komentara, Umetni sliku, Prilozi i isječci, Sadržaj pri izvozu, Povezani navod, Bilješke mentora, Izmjene i podrijetlo, Poveži novo mjesto: nisu dodani; naslov se ne nalazi u kodu, a za svaki treba najprije potvrditi je li funkcija ikad postojala pod drugim imenom (pretraga po funkciji nije dovršena).
- Usporedba predaja i Reprodukcija verzija: diraju predaju i verzije, zasebni kritični zadatak.
- Varijanta odlomka: dijalog mijenja odlomak (shema dokumenta v4), zasebno pitanje.
- Ostale ćelije ostaju „treba preglednik” (snimke radi lab-editor).

## Drugi krug parova (po funkciji, git grep)

| ogledni dijalog | naš par | stanje |
|---|---|---|
| Prilagodi alate (app.js:62) | sample-commands.ts "custom" -> "customise" | postoji, usporedba polja treba preglednik |
| Isječak (app.js:84) | sample-commands.ts "stash" (Spremi isječak) | postoji |
| Predlošci komentara (app.js:93) | src/components/editor/work-head/WorkWindows.tsx, work-head.messages.hr.ts | postoji |
| Izmjene i podrijetlo (app.js:87) | WorkWindows.tsx, work-local.ts | postoji |
| Bilješke mentora (app.js:69) | host/teacher/mentorships/MentorNotes.tsx | postoji na nastavničkoj strani, izvan editora |
| Umetni sliku (app.js:187) | image/ImageHost.tsx (odabir datoteke, bez dijaloga s opisom) | namjerno drugačije do odluke: ogledni dijalog traži polja opisa i alt teksta, što dira shemu slike i prijenos; otvoreno pitanje |
| Prilozi i isječci (tools.js:79) | nema (sample-commands.ts: ED-OGL-PANELI) | područje ED-OGL-16 |
| Sadržaj pri izvozu (tools.js:199) | nema | mijenja polje dokumenta (work.fields.toc) i izvoz; otvoreno pitanje |
| Povezani navod (tools.js:365) | nema | traži klik na navod u tekstu (područje ED-OGL-12/13); otvoreno pitanje |
| Poveži novo mjesto (review.js:26) | nije provjereno u comments/ | treba usporedbu, područje komentara |

Napomena: nijedan dijalog iz ovih popisa nije novo dodan; usporedba polja, Entera, Esc i fokusa nije provedena za parove u tablici (ostaje „treba preglednik” i daljnji rad).

Napomena: device-forget.test.ts prvi put pao zbog isteka 5 s pod opterecenjem; ponovljeno kroz teska.ps1 prolazi (15/15, 3,4 s), dakle bio je prespor zbog opterecenja.
