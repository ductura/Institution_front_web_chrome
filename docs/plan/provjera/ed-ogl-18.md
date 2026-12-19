# ED-OGL-18: nastavnički pregled (review.js), tablica provjere

Izvor: `packages/app/public/ogledni-rad/review.js` (198 redaka) i `editor.css` (.chat, .preview, .thread, #modal). Postupak: usporedba CSS vrijednosti u kodu, bez preglednika.
Stupci T = tamna tema, S = svijetla tema, uz 1440 / 1250 / 1050 / 400 px. Oznake: isto, popravljeno <commit>, namjerno drugačije: <razlog>, treba preglednik.
Sirovi popis: 21 funkcija i 83 poziva dijaloga u radu; ovdje su samo oni iz `review.js`.

Pravilo vrijedi za sve retke koji koriste zajednički okvir dijaloga (`src/components/editor/ogl-dialog/ogl-dialog.module.css`): njegove vrijednosti (#modal 528/690 px, polumjer 19, zaglavlje, X 35 px, .entry, .infoBox, .note, .field, .foot, animacija oglOpen 0,15 s, ploča na 760 px i ispod, 382 px) već su preslikane iz `editor.css` i `mobile.css` u obje teme (ED-OGL-6). Zato je u tim redcima 400 px pokriven istom pločom; pikselnu provjeru širine radi lab-editor.

| Stvar | review.js | Naš kod | T 1440 | T 1250 | T 1050 | T 400 | S 1440 | S 1250 | S 1050 | S 400 |
|---|---|---|---|---|---|---|---|---|---|---|
| Nit razgovora: odgovor (.chat, .chat.student) | review.js:61-64, editor.css:199 | comments/comments.module.css `.reply`, CommentsPanel.tsx, walk.tsx | popravljeno (ovaj commit) | popravljeno | popravljeno | treba preglednik | popravljeno | popravljeno | popravljeno | treba preglednik |
| Kartica niti (.thread, num, boje po vrsti) | editor.css:153-162 | right/thread/thread.module.css | isto | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Novi komentar / Pitaj mentora (composeComment) | review.js:19-32 | CommentsPanel.tsx dijalog "new" | isto (okvir) | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Komentar: polje "Mjesto" (cijeli rad, naslov, odlomak, svaki čvor) | review.js:21-25,33-37 | nema | otvoreno pitanje 1 | | | | | | | |
| Komentar: vrsta, brzi odgovori, prijedlog zamjene, "U plan dorade" | review.js:27-29 | paleta vrsta, predlošci, prijedlog (suggestion), plan na Radu | isto (izgled) | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Citat u dijalogu (blockquote/.excerpt) | review.js:39,42, editor.css:178 | `o.excerpt` | isto | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Razgovor (talk) kao dijalog | review.js:57-67 | nit u ploči (ThreadCard), ne dijalog | namjerno drugačije: razgovor je kartica u desnoj ploči, kao i u radu (.thread) | | | | | | | |
| Prijedlog mentora, Primijeni/Odbij | review.js:63,152-155 | suggestion kartica (decideSuggestion) | isto | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Dorada (proof) usporedba riječi (.preview ins/del) | review.js:79-86, editor.css:201 | diff/SubmissionComparisonDialogs.module.css `.preview`, ins #66bd844d, del #da806b4d | isto | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Plan dorade | review.js:87-92 | right/mentor-windows/PlanWindow.tsx | isto (okvir), popis zadataka u Radu | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Konzultacije / zapisnik | review.js:93-98 | work/consult | treba preglednik | | | | | | | |
| Povijest rada, Poslane verzije, Osobne kopije | review.js:99-102 | work-history/WorkHistoryDialog.tsx | isto | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Usporedba predaja (grid2, diff) | review.js:103-117 | diff/VersionComparison, CompareWithDialog | isto | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Reprodukcija verzija | review.js:118-128 | veza na reprodukciju (replayHref), ne dijalog s 2 s intervalom | namjerno drugačije: reprodukcija je naša stranica s pravim zapisom pisanja (funkcija koje rad nema); otvoreno pitanje 3 | | | | | | | |
| Predaj rad / Proba predaje | review.js:129-134 | right/PregledGroup.tsx (OglScope) | isto (okvir) | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Potvrda predaje | review.js:135-137 | work/review/SubmitRow | treba preglednik | | | | | | | |
| Pregled dorade / Vrati na doradu | review.js:85 | teacher/revision, work/review/ReviewHost | isto (okvir) | isto | isto | treba preglednik | isto | isto | isto | treba preglednik |
| Pauza reprodukcije pri skrivanju kartice | review.js:3-6 | nema (naša reprodukcija je zasebna stranica) | namjerno drugačije: nema intervala u dijalogu | | | | | | | |

Brojke: 17 redaka. Redaka s „isto”/„popravljeno” u većini ćelija: 11 (po 6 ćelija „isto”, 2 „treba preglednik” za 400 px), 1 s „popravljeno” (odgovor niti), 3 „namjerno drugačije”, 2 samo „treba preglednik”, 1 otvoreno pitanje.

## Otvorena pitanja
1. Polje „Mjesto” u novom komentaru (cijeli rad, naslov rada, odlomak, odabrani čvor) mijenja oblik zapisa komentara (sidra) i dira shemu; nije napravljeno.
2. „Dodaj u moj plan dorade” u dijalogu komentara povezuje komentar s planom (Rad); ostaje tamo gdje jest, bez promjene podataka.
3. Reprodukcija verzija u oglednom radu je 2 s interval nad poslanim kopijama; naša je stvarna reprodukcija pisanja. Ne mijenjam.
4. Odluka 7. 12. (predan rad nastavniku izgleda drugačije) ostaje; paket V2_1 nije uspoređivan, ogledni rad ima prednost kad bi se razišli.
