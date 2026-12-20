# ED-OGL-17 (b): plan proširenja oblikovanja u `packages/editor-core`

Stanje: **samo plan, čeka pregled.** Prije pregleda ne mijenjam shemu dokumenta ni motor (nalog lab-editora, 19. 12.). Dio (a) (gumbi na traci) je na grani `ed/ogl-17-oblikovanje`, tablica provjere je u `ed-ogl-17.md`.

## 1. Što već postoji (provjereno u kodu)

| Što | Gdje |
| --- | --- |
| Shema v5 (`DOCUMENT_SCHEMA_VERSION_V5 = 5`) | `packages/editor-core/src/document/document/schema.ts:498` |
| Precrtano kao oznaka v5 (`STRING_MARKS_V5`) | `packages/editor-core/src/document/document/validate-marks-v4.ts:24`; redoslijed oznaka `MARK_V5_ORDER` u `schema.ts:463` |
| Indeks i eksponent (v4 i v5), međusobno isključivi | `validate-marks-v4.ts` (MARKS_EXCLUSIVE) |
| Poravnanje odlomka (`center`, `right`, `justify`) i uvlaka do 4 | `schema.ts:503`, `schema.ts:505`; `ParagraphV5` u `packages/editor-core/src/editor/extensions-v5.ts:132` |
| Razina stavke popisa (0..2), Tab i Shift-Tab | `extensions-v5.ts:24-110` |
| Oznaka `strike` u motoru | `extensions-v5.ts:158` (`Strike`) |
| Pregled i predani rad čitaju v5 | `packages/app/src/host/editor/readonly/ReadOnlySheetText.tsx:57`, `packages/app/src/host/student/submission/submitted-editor.ts:24` |

Zaključak: **shemu ne treba mijenjati** za četiri alata iz §7. Precrtano, indeks i eksponent već su u shemi; „Ukloni oblikovanje” je naredba, ne oznaka. Novi broj verzije sheme nije potreban.

## 2. Što ostaje za (b)

1. **Word izvoz (SRV).** Izvoz u Word radi poslužitelj (`src/client/work-export.ts`, `format=docx`). U oglednom radu `office.js:74` pretvara `STRIKE`/`S` u `<w:strike/>`, a `SUP`/`SUB` u `w:vertAlign`. Treba provjeriti izvozi li SRV `strike`, `sup` i `sub` iz v5 te poravnanje (`w:jc`), uvlaku (`w:ind`) i razinu popisa (`w:numPr`/`w:ilvl`). To je ugovor, pa ide Poslužitelju kao BLOK s točnim poljima; ja to ne pišem.
2. **Word uvoz.** Uvoz u editoru zasad prima samo tekst (`src/components/editor/import/text-import.ts`, `.docx` se odbija). Uvoz oblikovanja iz Worda je zaseban zadatak, nije dio (b).
3. **Stari radovi otvaraju se jednako.** Dodati test u `packages/editor-core`: dokument v1–v4 bez novih oznaka učitava se i sprema bajt po bajt jednako (hash kanonskog oblika), a v4 rad s `sup`/`sub` ostaje v4. Postojeći testovi `validate-v5.test.ts` i `capture-v5.test.ts` se ne mijenjaju, samo se dopunjuju.
4. **Prelazak v4 → v5 za postojeće radove.** Precrtano se nudi samo kad je potvrđena verzija rada 5 (`confirmedWorkSchemaVersion`). Hoće li poslužitelj postojeći v4 rad podići na v5 (i kada) odluka je ugovora i evidencije, dakle Poslužitelj (vlasnik ugovora). Ovdje je to ovisnost, ne prijedlog.
5. **Sposobnost poslužitelja.** Podcrtano ima zaglavlje `ductura-underline: v4` (`src/client/evidence-ingest.ts`). Za `strike`, `sup` i `sub` takvog zaglavlja nema; dio (a) ih nudi kad shema rada ima oznaku. Treba odluka Poslužitelja treba li i njima zaglavlje.
6. **Zajednička logika s paletom.** Isključivanje `sup`/`sub` i opseg „Ukloni oblikovanje” sada su u `src/components/editor/commands/palette-sample-c.ts` (paleta) i u `packages/app/src/host/editor/toolbar/format-marks.ts` (traka, koja koristi `CLEAN_MARKS` i `cleanFormatting` iz palete). Kasnije paleta može koristiti `format-marks.ts`; to je područje izbornika (ED-OGL-12).

## 3. Redoslijed nakon pregleda

1. Test „stari radovi jednako” u `packages/editor-core` (bez promjene koda motora).
2. BLOK Poslužitelju: Word izvoz `strike`/`vertAlign`/`w:jc`/`w:ind`/`w:numPr` iz v5, zaglavlje sposobnosti i prelazak v4 → v5.
3. Tek po odgovoru: provjera izvoza u Word na primjeru (snimka u Wordu uz tablicu provjere).

Rizik: kritično (shema i evidencija), pa pregled na točnom headu prije spajanja.

## 4. Stanje dijela (b)

- Korak 1 napravljen: `packages/editor-core/src/editor/old-works-format.test.ts`. v4 rad s `sup`/`sub` (`FIXTURE_V4`) i v3 rad otvaraju se i spremaju u iste kanonske bajtove (JCS), v4 ostaje v4, `strike` postoji samo u shemi v5, a eksponent pa indeks na v4 radu daju valjan v4 dokument samo s indeksom. Kod motora i shema nisu mijenjani. Bajtove v1–v4 zlatnih vektora već drži `golden-pin-v1-v4.test.ts`.
- Korak 2, tekst BLOK-a za Poslužitelja (šalje ga lab-editor, ne ovaj podagent):

  > EDITOR · BLOK ED-OGL-17 (b): (1) Izvozi li `format=docx` iz dokumenta v5 oznake `strike` (`<w:strike/>`), `sup`/`sub` (`<w:vertAlign w:val="superscript|subscript"/>`), poravnanje odlomka (`w:jc` za `center`/`right`/`justify` iz `PARAGRAPH_ALIGNMENTS`), uvlaku (`w:ind`, 0–`MAX_PARAGRAPH_INDENT`) i razinu popisa (`w:numPr`/`w:ilvl` iz `LIST_LEVELS`)? (2) Treba li `strike`, `sup` i `sub` zaglavlje sposobnosti kao `ductura-underline: v4`? (3) Hoće li i kada poslužitelj postojeći v4 rad podići na v5? Do odgovora traka nudi precrtano samo na potvrđenom v5 radu.
- Odgovor Poslužitelja (19. 12., stanje SRV maina):
  - Sheme v5 na poslužitelju još nema; dolazi kroz ED-OGL-POPISI-SRV („v4 + razina stavke popisa”).
  - Današnji izvoz `docx` iz v4: `sup`/`sub` da (`w:vertAlign`). `strike` ne. `w:jc` samo za naslove i slike. `w:ind` samo fiksno za popise i citate. Razina popisa ide kao uvlaka, ne kao `w:numPr`.
  - Zaglavlje sposobnosti ne treba, jer to nosi `workSchemaVersion` 5. Poslužitelj traži od orkestratora da `strike`, poravnanje i uvlaku doda u opseg ED-OGL-POPISI-SRV.
  - v4 rad ostaje v4, bez pretvorbe. Precrtano samo na potvrđenom v5 radu je ispravno.
- Daniel je 19. 12. odobrio da v5 nosi `strike`, poravnanje i uvlaku (#2074, komentar 7859409946). To radi Poslužitelj u ED-OGL-POPISI-SRV.
- Korak 3 (provjera u Wordu) čeka spajanje ED-OGL-POPISI-SRV.
