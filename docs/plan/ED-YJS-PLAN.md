# ED-YJS-PLAN: y-prosemirror za „nastavnik uživo” i komentare

Status: PLAN (samo dokument, bez koda). Zadatak `ed-yjs-plan`, nalog `wedyjs-plan`, 11. 12. 2026.
Izvor: LAB-EDITOR PITANJE c.7630231377 (stavka 8 ED-YJS, Daniel „želim sve”) i DOPUNA c.7630453572 („prvi korak: radi li to već Lekta ili naš kod”).

## 1. Nalaz prvog koraka: naš kod to već radi, drugim putem

Lekta ovdje nije relevantna (ona radi oblik teksta: citati, pravila fakulteta, jezik), pa je provjera nad našim kodom. Obje stavke zadatka već postoje u produkciji koda, i to svjesnom odlukom bez CRDT-a.

| Stavka | Što već radi | Gdje |
| --- | --- | --- |
| Nastavnik uživo | Student objavljuje **zadnje stanje** rada (cijeli kanonski dokument kao JCS bajtovi, bez koraka, ključeva i vremena); nastavnik ga čita samo za čitanje. Sat: 1 s, povrat 2 do 30 s. Prikaz samo iz točnih bajtova čiji SHA-256 je ETag. | `src/client/live-publisher.ts`, `src/client/live-reader.ts`, `src/components/teacher/LiveWorkView.tsx`, `LiveWorkFrame.tsx`; ugovor `live.document.put` i `live.document.get` (2.9.1) |
| Komentari | Komentar je **zaseban zapis s sidrom**, ne oznaka u dokumentu; klijent sidro razrješava prema tekstu koji drži (`exact` i `moved` daju mjesto, `ambiguous` i `missing` ne daju). Nacrti, objava, banka komentara, prijedlozi izmjena. | `packages/editor-core/src/editor/comment-anchor.ts`, `src/client/comments.ts`, `src/components/editor/CommentPanel.tsx`, `src/components/teacher/TeacherComments.tsx`; operacije `work.comments.publish*.post`, `work.comment-drafts*`, `teacher.comment-bank*` |
| Pravilo međustanja | Međustanja se vide „uživo i u reprodukciji”, nikad kao zapis u dokumentu ili usporedbi. | `docs/nalazi/paritet-nastavnik.md` N-11 |

U repou nema ni jedne ovisnosti ni upotrebe `yjs`, `y-prosemirror` ni `y-protocols` (provjereno pretragom paketa i izvora).

Temelj odluke (ne mijenja se ovim planom):

- D-142 i `docs/BACKEND.md` §4.12: kanal „zadnjeg stanja”; PRODUCT §5 pravilo 4: nema koraka, ključeva ni vremena u kanalu uživo.
- D-203 (1. 11. 2026.): tok nastavničkih izmjena po D-34 **bez novog modela istodobnog uređivanja** (B1 u tom dokumentu).
- Odluka 27. 11.: tijelo `live.document.get` je bajt-točno s ETagom; nova polja i zaglavlja tek nakon F4 i uz odluku.
- Komentar uz odlomak je zapis s pravima i revizijskim tragom (B-10), ne stanje dokumenta.

**Preporuka:** y-prosemirror se NE uvodi za pilot. Dodao bi drugi put uz postojeći kanal zadnjeg stanja, što DOPUNA izričito zabranjuje („ne uvodi drugi put”), a CRDT korak (operacija) po prirodi prenosi upravo ono što pravilo 4 zabranjuje u kanalu. Ostatak dokumenta je plan za slučaj da Daniel ipak odluči uvesti istodobno uređivanje (nakon pilota), kako bi odluka imala cijenu i uvjete, i definira što je potrebno prije nego što bi zadatak provedbe smio početi.

## 2. Što bi y-prosemirror uopće dao, a što ne

Daje: istodobno uređivanje istog dokumenta (nastavnik i student), pokazivače drugih sudionika, spajanje bez izgubljenih promjena.

Ne daje i ne smije zamijeniti:
- sidra komentara (komentar ostaje zapis; Yjs relativne pozicije bile bi samo mogući izvor sidra, ne spremnik komentara);
- evidenciju (potpisani prijem i dnevnik događaja ostaju jedini izvor istine, `SYNCED` znači samo potpisani prijem);
- pravilo D-34 (izravne izmjene nastavnika pripisane i označene; ne tiho spajanje).

Zato je smislen opseg samo: (A) nastavnik uživo kao **pogled** koji prati student stanje, i (B) komentari uživo kao **obavijest** da je zapis nastao. Obje stavke danas rješava polling 1 s; dobit od CRDT-a je ispod praga uočljivosti za pilot.

## 3. Dopustivost i licence (LICENCE, Daniel 11. 12.)

Pretpostavljeni paketi: `yjs`, `y-prosemirror`, `y-protocols`, `lib0` (sve MIT prema izvornim repozitorijima). Prije dodavanja obvezno: `pnpm licenses list` na stvarnom stablu, uključujući posredne ovisnosti, i veličina paketa (`yjs` + `y-prosemirror` ulaze u bundle editora). Poslužiteljski transport mora biti naš (SRV ruta), ne `y-websocket` poslužitelj kao zasebna usluga. Ako provjera pokaže copyleft ili dvojnu licencu, nema zamjene unutar plana: BLOK s pitanjem. Ovaj plan ne dodaje nikakvu ovisnost.

## 4. SRV sinkronizacija (kritično)

Ne gradi se ništa dok vlasnik ne odluči (vidi §9). Ako se gradi:

1. **Transport.** Nova SRV ruta u `server/contracts/routes/` (novi ugovor, aditivno; `contracts:breaking` ne smije pasti). Vezano uz sesiju AAI@EduHr (D-09), isti CSRF i `Sec-Fetch-Site` zaštitni sloj kao ostale mutacije. Bez zasebnog javnog WebSocket poslužitelja izvan Edgea.
2. **Pohrana.** Yjs dokument nikad nije izvor istine rada. Izvor ostaje kanonski dokument (JCS, ETag). Y.Doc je izvedeni, privremeni sloj sobe; spremanje stanja iz sobe u kanonski dokument ide jedinim postojećim putem (`live.document.put` pod istim zaključavanjem i ETagom), jednom po stabilizaciji.
3. **Jedan pisac po radu.** Student je vlasnik dokumenta; nastavnik u sobi je zadano „samo čita” (kao danas). Pisanje nastavnika je tek D-34 tok: izravna izmjena nastavnika je zaseban događaj s pripisivanjem, ne korak u zajedničkom Y.Docu studenta.
4. **Sukobi i povrat.** Ako soba nestane, vrijedi zadnje spremljeno kanonsko stanje; klijent koji nije u sobi radi kao danas (lokalni dnevnik, drain, potpisani prijem).
5. **Ograničenja.** Gornja veličina poruke i sobe, ograničenje brzine po sesiji, istek sobe; veličine kao imenovane konstante, ne vrijednosti u UI.

## 5. Prava i RLS

- Pristup nastaje iz odnosa, ne iz uloge (Ustav C-23): u sobu rada smije ući samo student vlasnik, nastavnik zadatka i mentor rada, svaki preko postojeće funkcije provjere odnosa. Isto pravilo kao `live.document.get`.
- Tuđi ili nepostojeći rad: 404 (ne 403), isto kao postojeće rute.
- Svaka nova tablica (ako je uopće treba, npr. za metapodatke sobe) ima RLS i retke u pgTAP matrici pristupa `db/main/tests/030-institution-access-matrix.sql`, uključujući negativne slučajeve za tuđu ustanovu i tuđeg korisnika. Nova SECURITY DEFINER funkcija je nova prava i traži Danielovo ODOBRENO (odluke 27. 11.).
- Komentari ostaju pod postojećim RLS-om (`B-10`); soba ne daje pristup komentarima koje student još ne smije vidjeti (nacrti i privatne bilješke nikad ne idu u kanal sobe).
- Klijent nikad ne piše izravno u tablice evidencije, predaje ni revizijskog traga; samo kroz RPC.

## 6. Evidencija

- Evidencija se **ne izvodi iz Yjs koraka**. Dnevnik događaja i potpisani prijem ostaju kakvi jesu; Yjs ne mijenja `SYNCED`.
- Tuđi (nastavnikov) unos u zajedničkom dokumentu ne smije se pojaviti kao studentov unos. Zato D-34 ostaje zaseban tok s pripisivanjem.
- Pravilo 4 (bez ključeva, vremena i koraka u kanalu uživo) i pravilo P-3 (sadržaj tipki samo u polju editora, zasebna klasa podataka) vrijede i za sobu: poruke sobe ne smiju nositi ritam unosa, tipke ni vremena događaja koja bi bila trajna.
- Svaka izmjena nastavnika koju prihvati student ponovno otvara pregled (već dogovoreno u M6).

## 7. Pravilo međustanja: samo u prikazu uživo

Ovo je tvrdo pravilo plana:

1. Međustanja (tipka po tipka, pomaknuti kursori, nepotvrđeni koraci) postoje samo u memoriji sobe i u prikazu uživo.
2. Ne spremaju se, ne ulaze u kanonski dokument, usporedbu verzija (N-11), izvoz, evidenciju, komentare ni obavijesti.
3. Spremljeno je samo stabilno stanje kroz postojeći put (§4.2). Reprodukcija ostaje jedino mjesto gdje se međustanja kasnije vide, iz evidencije, ne iz sobe.
4. Pokazivači i prisutnost ne šalju se u pohranu i ne bilježe; nestaju s izlaskom iz sobe.
5. Test (kad se gradi): zatvaranje sobe ne ostavlja nikakav trag koraka u bazi ni u dnevniku (negativan test na tablice i dnevnik).

## 8. Komentari uživo

- Zapis komentara se i dalje stvara postojećim rutama; soba samo javlja „komentar je objavljen” (identifikator, ne sadržaj), a klijent dohvaća zapis kroz `/api/v1` s punim provjerama prava.
- Sidro: ostaje tekstualno sidro koje se razrješava prema tekstu (`exact`, `moved`, `ambiguous`, `missing`). Yjs relativne pozicije ne zamjenjuju ga jer bi vezale komentar uz CRDT stanje koje se ne sprema.
- Objava komentara koju student ne smije vidjeti (nacrt) ne šalje se u sobu.

## 9. Odluka koju treba donijeti i slijedeći zadaci

Za Daniela (jedno pitanje, preporuka je (a)):
- (a) **Ne uvoditi** y-prosemirror za pilot; ostaje kanal zadnjeg stanja i zasebni zapisi komentara. Zadatak se zatvara ovim planom.
- (b) Uvesti nakon pilota kao „nastavnik uživo” samo za čitanje s nižom latencijom, uz zadatke ispod.
- (c) Uvesti istodobno uređivanje (mijenja D-203 B1 i pravilo 4; traži novu odluku i izmjenu PRODUCT/BACKEND).

Zadaci provedbe, tek nakon odluke (b) ili (c), svaki zaseban PR, SRV kritično:
1. ED-YJS-SRV (kritično): ugovor i ruta transporta, ograničenja, 404/401 slučajevi, pgTAP redovi ako postoji tablica.
2. ED-YJS-WEB: veza `y-prosemirror` na prikaz uživo samo za čitanje, uz provjeru licenci i veličine paketa; nova ovisnost u paket koji je koristi (`packages/editor-core`).
3. ED-YJS-EVIDENCIJA (kritično): dokaz da soba ne mijenja dnevnik, prijem ni `SYNCED`.
4. ED-YJS-KOMENTARI: obavijest „komentar objavljen” kroz sobu, bez sadržaja.
5. Dokaz: axe, lint i testovi; e2e s dva preglednika (student, nastavnik); negativan test za tuđi rad.

## 10. Otvoreno

- Stvarna veličina paketa i posredne licence nisu mjerene (plan ne dodaje ovisnost).
- Nema potvrde da P-3 i pravilo 4 prihvaćaju Yjs poruke bez pravnog mišljenja; za stvarne studente vrijedi dodatno mišljenje i DPIA kao i za ostale nove tokove podataka.
- Dokumenti Ductusa (PRODUCT, BACKEND) mijenjaju se samo kroz orkestratora; ovaj plan ih ne dira.
