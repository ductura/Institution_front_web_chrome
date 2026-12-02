# Cijeli editor u jednom PR-u (ED-CIJELI)

Odluka vlasnika (Daniel, 1. 12. 2026.): editor se dovršava u **jednom PR-u** (grana `ed/cijeli-editor`), zajedno s vlasnikom, i spaja u `main` kad je gotov. Ovo je svjesna iznimka od pravila „jedan zadatak = jedan PR” i granice od ~400 redaka.

## Mjerilo

- Izvor istine: prototip `docs/prototip/editor/` i `docs/prototip/INVENTAR-editor.md`, uz `docs/prototip/ODGOVORI-DANIEL-2026-11-19.md`.
- Popis razlika: `docs/nalazi/paritet-editor-3.md` (revizija 1. 12., osvježava `paritet-editor-2.md` od 23. 11.). Zatvaramo retke „odstupa” i „nedostaje”.
- „Odgođeno po planu” (shema v4, pravopis, pomoćnik …) ostaje odgođeno, osim ako vlasnik odluči drukčije (vidi Odluke).
- Funkcije koje već rade u aplikaciji ostaju; izgled ide po prototipu.

## Tok

1. Osvježiti reviziju pariteta nad svježim `main` (od 23. 11. spojeno je dosta VIZ i ED posla).
2. Proći s vlasnikom odluke iz `paritet-editor-2.md` („Stavke koje traže vlasnikovu odluku”) i upisati ih ovdje.
3. Raditi koracima ispod; svaki korak je zaseban commit, CI mora ostati zelen.
4. Na kraju: živa provjera u pregledniku (1440, 1250, 1050, 400 px), `ci-ok` zelen, SPREMAN na #2063, spaja orkestrator.

Što traži poslužitelj (rute ili polja u ugovoru) javlja se kao BLOK Poslužitelju; dotad je ta stavka onemogućena u sučelju, ne glumljena.

## Koraci

Brojevi su iz „PRIJEDLOG ZADATAKA” u `paritet-editor-2.md`. Kvačica znači „uglavnom gotovo” prema reviziji 1. 12.; ostatak se zatvara kroz retke u `paritet-editor-3.md`.

- [x] 25 Lažni poslužitelj: VIZ „puno” otvara editor (`/me` s `journalScope` i `sessionTag`)
- [x] 1 Alatna traka: `behaviour` u `StudentToolbar` (opisi, Više, sklapanje, prilagodba, kontekst, mobilno) (`toolbar/ToolbarBehaviour.tsx`, `StudentToolbar.tsx:410-411,508`; paritet r.484 do r.497, r.505, r.509: postoji; r.481, r.501 i r.508 odstupaju i ne spadaju u ovaj korak)
- [x] 2 Prečaci: vezati ili skinuti s popisa (`toolbar/alt-f10.dom.test.ts`, `shortcuts/shortcut-parity.test.ts`, `shortcut-definitions.ts`; paritet r.486, r.512, r.551 i NOVO Popis prečaca: postoji)
- [x] 23 Tipografija lista i „Predaja rada” u zaglavlju (`shell/prototype-look.css:211-275`; paritet §1.9 i NOVO §1.2 Predaja rada: postoji)
- [x] 9 Preskoči na sadržaj, Traži, poveznica na Podrijetlo (klijent gotov, čeka Poslužitelja: ruta podrijetla, paritet B98; preskok je montiran, `EditorPageWork.tsx:317-321`, i Traži radi; poveznica na Podrijetlo još ide kroz `client/provenance-fake`)
- [x] 6 Lijevi panel: redak poglavlja, podnožje raila, rokovi i napredak (klijent gotov, čeka Poslužitelja: rok poglavlja, paritet B103, i fakultetski rokovi/pravila, B21; redak poglavlja, podnožje, napredak i rok dorade (C-16, B20) postoje)
- [x] 7 Desni panel: brojači, opseg, „Uz tekst” (`layout-prefs/RightPanel.tsx:3,13,57-61,109-122`, `panel-counts.test.ts`, `right/PregledGroup.tsx:83-84`; paritet §1.11, §2.1 desni panel A/B/C i prune.js obavijesti: postoji)
- [x] 8 Dijalog „Prilagodi panel”
- [x] 16 Izbornici Umetni, Uredi/Oznake, Prikaz (klijent gotov, čeka Poslužitelja: shema v4 za tablicu i inačicu, r.582; izbornici postoje, r.490, r.492, r.494, r.499; tablica i inačica onemogućene uz razlog; stavka inačice dobiva natuknicu s razlogom, pisac izbornika to radi sada)
- [x] 17 Popoveri oznaka u tekstu (klijentski dio gotov: popoveri za navod, [?] i rupu postoje s tekstom prototipa; r.524 prefill autora i godine, r.525 „Zadnje korišteni” i bilješka na uređaju, r.519 savjeti u „Na ovom mjestu”, kartica komentara r.523. Ostaje samo: r.522 privatna bilješka uz tekst, čeka Poslužitelja (nema rute ni polja u dokumentu, Q-6), i razina 4 oznaka „Zalijepljeni tekst” / „Tekst iz pomoćnika”, čeka C-13)
- [x] 18 Naredbena paleta i `/` naredbe (`commands/palette.ts`, `toolbar/palette-request.ts`; paritet r.510, r.511, r.550: postoji)
- [x] 10 Izvori za studenta (`sources-mention/LiteratureList.tsx:76-118`, `SourcesMention.tsx` /fakultet i /sastavnice, `quick-source/server-lookup.ts`; paritet B62, B63, B71, B90, §2.1 kartica Izvori: postoji)
- [x] 11 Navodi prema izvoru (`citations/CitationPopover.tsx:30-60,95-96` s „Otvori Literaturu”; paritet B37: postoji)
- [x] 12 Sitnice i „Riješi redom”
- [x] 3 `MentorCard` u kartici Mentor
- [x] 4 Konzultacije i kriteriji ocjene
- [x] 5 Pomoć u pisanju (`host/editor/assist/*`) i Nit rada
- [x] 13 Komentari za studenta
- [x] 14 Nastavnik: etape, poruke, Pregled runde (klijent gotov: Etape, Poruke i Pregled runde su na nastavničkoj stranici, `teacher/work/RoundButton.tsx`; B44, B46, B58 i D69 postoje, čeka Poslužitelja samo potvrdu da student smije zvati rute `work.submitted-round.get`, `work.versions.get`, `work.compare.get`; traka nastavnika u editoru je odstupa po dizajnu, r.481, B57; pripada piscu mentora/nastavnika, ne ovom području)
- [x] 15 Pošalji doradu (čeka rutu `send`)
- [x] 19 Izjava o AI-ju kao dijalog (`right/DeclarationEntry.tsx`, `right/declaration-entry.dom.test.ts`, `commands/palette.ts:93`; paritet D78 i odluka 13)
- [x] 20 „Usporedi s …” kao jedan izbornik (`VersionComparison.tsx`, mode „with”; paritet D36: postoji)
- [x] 21 Proba predaje: proslijediti podatke (`rehearsalSupplementsFor`; paritet D28: postoji; B73 „potvrdni kod nastaje pri predaji” odstupa po dizajnu)
- [x] 22 „Kako vidi nastavnik”
- [x] 24 Manji dodaci (nema popisa; sve poznato postoji: r.537, B95, B82, D55)

## Odluke vlasnika

Vlasnik je odlučio 1. 12. 2026. Time je odgođeno iz plana (shema v4, pravopis, podrijetlo, dodaci) uvučeno u ovaj PR. Sve što traži poslužitelj ide kao zadatak Poslužitelju preko orkestratora; dotad je u sučelju onemogućeno, ne glumljeno.

| # | Pitanje | Odluka |
|---|---|---|
| 1 | Shema v4 u pilotu? | U ovaj PR (tablica, slika, formula, kod, marker, stranice, naslovnica). Spremanje blokova traži Poslužitelja. |
| 2 | „Kako vidi nastavnik” prije pilota? | Spojiti sad: pogled samo za čitanje. |
| 3 | Prečaci: vezati ili skinuti? | Vezati sve. |
| 4 | Pošalji doradu: ruta `send` prije pilota? | Tri polja (Kome / Što / Zašto) sad; proširenje ugovora traži Poslužitelja. |
| 5 | Kriteriji ocjene: operacija na poslužitelju u ovom krugu? | Da, sad; operacija na Poslužitelju. |
| 6 | Zapisnik konzultacija: privatni ili zajednički? | Zajednički (kao danas); izgled po prototipu. |
| 7 | Privatna bilješka mentora i „Dokle sam stao” u pilotu? | Da, oboje; ugovor na Poslužitelju; privatna bilješka po PRODUCT §5 pravilo 5. |
| 8 | Vrste komentara i runde (Q-6)? | Da, u ovaj PR; proširenje ugovora `comments` na Poslužitelju. |
| 9 | Podrijetlo teksta: opseg za studenta | Sve kao prototip; podaci koji nedostaju traže Poslužitelja. |
| 10 | Fraze, Kostur za obranu, Sesija pisanja, Novi prazan rad | Sve četiri ulaze (Fraze, Kostur za obranu, Sesija pisanja, Novi prazan rad). |
| 11 | Pravopis i savjeti pisanja prema pilotu | Da, sve (pravopis, savjeti, isticanje, prikaz stranica). |
| 12 | Usporedba verzija: i trenutni nacrt? | I trenutni nacrt. |
| 13 | Izjava o AI-ju: dijalog ili korak predaje? | Dijalog u editoru. |
| 14 | Direktne izmjene nastavnika ostaju? | Ostaju. |
| 15 | „Predaja rada” i prebacivač lista u zaglavlju | Potvrđeno, ostaju u zaglavlju. |
| 16 | Profil pravila fakulteta, banner o prazninama, C-19 | Pravi profil pravila fakulteta sad; traži Poslužitelja. |
