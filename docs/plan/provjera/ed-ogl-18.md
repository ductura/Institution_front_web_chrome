# ED-OGL-18: nastavnički pregled (review.js), tablica provjere

Izvor: `packages/app/public/ogledni-rad/review.js` (198 redaka) i `editor.css` (.chat, .preview, .thread, #modal). Postupak: stupci 1440, 1250 i 1050 usporedbom CSS vrijednosti u kodu (ED-OGL-11..18); stupci 400 px u pregledniku (Playwright snimke uz lažni API, obje teme, 19. 12.) za redove Nit, Kartica, Novi komentar, Plan dorade, Usporedba, Potvrda predaje i Pregled dorade. Gdje piše „nije mjereno”, snimke nema.
Stupci T = tamna tema, S = svijetla tema, uz 1440 / 1250 / 1050 / 400 px. Oznake: isto, popravljeno <commit>, namjerno drugačije: <razlog>, treba preglednik.
Sirovi popis: 21 funkcija i 83 poziva dijaloga u radu; ovdje su samo oni iz `review.js`.

Pravilo vrijedi za sve retke koji koriste zajednički okvir dijaloga (`src/components/editor/ogl-dialog/ogl-dialog.module.css`): njegove vrijednosti (#modal 528/690 px, polumjer 19, zaglavlje, X 35 px, .entry, .infoBox, .note, .field, .foot, animacija oglOpen 0,15 s, ploča na 760 px i ispod, 382 px) već su preslikane iz `editor.css` i `mobile.css` u obje teme (ED-OGL-6). Zato je u tim redcima 400 px pokriven istom pločom; pikselnu provjeru širine radi lab-editor.

| Stvar | review.js | Naš kod | T 1440 | T 1250 | T 1050 | T 400 | S 1440 | S 1250 | S 1050 | S 400 |
|---|---|---|---|---|---|---|---|---|---|---|
| Nit razgovora: odgovor (.chat, .chat.student) | review.js:61-64, editor.css:199 | comments/comments.module.css `.reply`, CommentsPanel.tsx, walk.tsx | popravljeno (#2448) | popravljeno | popravljeno | isto (donji list) | popravljeno | popravljeno | popravljeno | isto (donji list) |
| Kartica niti (.thread, num, boje po vrsti) | editor.css:153-162 | right/thread/thread.module.css | isto | isto | isto | isto (donji list) | isto | isto | isto | nije mjereno |
| Novi komentar / Pitaj mentora (composeComment) | review.js:19-32 | CommentsPanel.tsx dijalog "new" | isto (okvir) | isto | isto | razlika: bočna ladica 368 px umjesto donjeg lista; okvir je u n06, popravak u ED-PARITET-NASTAVNIK (sadržaj forme čeka #2434) | isto | isto | isto | razlika, kao T 400 |
| Komentar: polje "Mjesto" (cijeli rad, naslov, odlomak, svaki čvor) | review.js:21-25,33-37 | nema | otvoreno pitanje 1 | | | | | | | |
| Komentar: vrsta, brzi odgovori, prijedlog zamjene, "U plan dorade" | review.js:27-29 | paleta vrsta, predlošci, prijedlog (suggestion), plan na Radu | isto (izgled) | isto | isto | isto (u ladici, vidi red Novi komentar) | isto | isto | isto | isto (u ladici) |
| Citat u dijalogu (blockquote/.excerpt) | review.js:39,42, editor.css:178 | `o.excerpt` | isto | isto | isto | nije mjereno (lažni podaci bez sidra u novom komentaru) | isto | isto | isto | nije mjereno |
| Razgovor (talk) kao dijalog | review.js:57-67 | nit u ploči (ThreadCard), ne dijalog | namjerno drugačije: razgovor je kartica u desnoj ploči, kao i u radu (.thread) | | | | | | | |
| Prijedlog mentora, Primijeni/Odbij | review.js:63,152-155 | suggestion kartica (decideSuggestion) | isto | isto | isto | nije mjereno (Primijeni/Odbij nije vidljivo na nastavničkoj strani) | isto | isto | isto | nije mjereno |
| Dorada (proof) usporedba riječi (.preview ins/del) | review.js:79-86, editor.css:201 | diff/SubmissionComparisonDialogs.module.css `.preview`, ins #66bd844d, del #da806b4d | isto | isto | isto | nije mjereno | isto | isto | isto | nije mjereno |
| Plan dorade | review.js:87-92 | right/mentor-windows/PlanWindow.tsx | isto (okvir), popis zadataka u Radu | isto | isto | isto (okvir: donji list); sadržaj drugačiji: uvod, harmonika, polje poruke na vrhu, kartice s tekstom umjesto sažetka i redaka stanja | isto | isto | isto | isto (okvir), sadržaj kao T 400 |
| Konzultacije / zapisnik | review.js:93-98 | work/consult | premješteno u ED-OGL-18-ZAPISNICI (dijalog u stilu oglednog rada, stranica ostaje rezervna ruta) |  |  |  |  |  |  |  |
| Povijest rada, Poslane verzije, Osobne kopije | review.js:99-102 | work-history/WorkHistoryDialog.tsx | isto | isto | isto | nije mjereno | isto | isto | isto | nije mjereno |
| Usporedba predaja (grid2, diff) | review.js:103-117 | diff/VersionComparison, CompareWithDialog | isto | isto | isto | razlika: otvara se kao bočna ploča 368 px (Dialog iz @ductura/ui) umjesto donjeg lista oglednog rada; komponenta je u src/components/editor/diff (zajednička sa studentom), prijedlog zadatka orkestratoru (dostupno iz Komentari → Usporedi s …) | isto | isto | isto | razlika, kao T 400 |
| Reprodukcija verzija | review.js:118-128 | veza na reprodukciju (replayHref), ne dijalog s 2 s intervalom | namjerno drugačije: reprodukcija je naša stranica s pravim zapisom pisanja (funkcija koje rad nema); otvoreno pitanje 3 | | | | | | | |
| Predaj rad / Proba predaje | review.js:129-134 | right/PregledGroup.tsx (OglScope) | samo studentski editor (Lab-editor); nastavnik nema predaju |  |  |  |  |  |  |  |
| Potvrda predaje | review.js:135-137 | work/review/SubmitRow | nastavnik: poveznica „Potvrda predaje →” ispod papira vodi na zasebnu stranicu, nije SubmitRow; vidljiva na svim širinama, obje teme |  |  |  |  |  |  |  |
| Pregled dorade / Vrati na doradu | review.js:85 | teacher/revision, work/review/ReviewHost | isto (okvir) | isto | isto | razlika: traka dorade iznad papira zauzima oko trećine zaslona (ED-PARITET-NASTAVNIK); „Pregled runde” iz Komentara također je bočna ploča 368 px, kao Usporedba | isto | isto | isto | razlika, kao T 400 |
| Pauza reprodukcije pri skrivanju kartice | review.js:3-6 | nema (naša reprodukcija je zasebna stranica) | namjerno drugačije: nema intervala u dijalogu | | | | | | | |

Sažetak, 18 redaka. Isto ili popravljeno na svim mjerenim širinama: Nit razgovora, Kartica niti, Komentar: vrsta, Potvrda predaje. Isto na 1440–1050, na 400 px nije mjereno: Citat, Prijedlog mentora, Dorada, Povijest rada. Razlika na 400 px: Novi komentar i Pregled dorade (okvir u ED-PARITET-NASTAVNIK), Usporedba predaja i Pregled runde (zajednički dijalog, otvoreno pitanje 5), Plan dorade (isti okvir, drugačiji sadržaj). Namjerno drugačije: Razgovor, Reprodukcija verzija, Pauza reprodukcije. Otvoreno: Mjesto (ED-OGL-18-MJESTO). Premješteno u ED-OGL-18-ZAPISNICI: Konzultacije. Samo studentski editor: Predaj rad.

## Otvorena pitanja
1. Polje „Mjesto” u novom komentaru (cijeli rad, naslov rada, odlomak, odabrani čvor) mijenja oblik zapisa komentara (sidra) i dira shemu; nije napravljeno.
2. „Dodaj u moj plan dorade” u dijalogu komentara povezuje komentar s planom (Rad); ostaje tamo gdje jest, bez promjene podataka.
3. Reprodukcija verzija u oglednom radu je 2 s interval nad poslanim kopijama; naša je stvarna reprodukcija pisanja. Ne mijenjam.
4. Odluka 7. 12. (predan rad nastavniku izgleda drugačije) ostaje; paket V2_1 nije uspoređivan, ogledni rad ima prednost kad bi se razišli.
5. Dijalozi Usporedi s … i Pregled runde (src/components/editor/diff, zajednički sa studentskim editorom) na 400 px su bočna ploča 368 px s praznim zaglavljem i sivim gumbima, a ne donji list oglednog rada. Mijenja se kao zaseban zadatak uz Lab-editor, ne u ovom PR-u.
6. Odgovor studenta u niti prikazuje se kao prazan mjehurić s vremenom: komentar je obrisan (deletedWindow, body null), a sučelje ne kaže da je obrisan. To je logika i ide orkestratoru.
