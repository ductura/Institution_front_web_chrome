# Razlike prototipa i aplikacije (PROTO-RAZLIKE-PROVJERA)

Stanje je `main` 8f51904a (WEB) i 7719ed4e (SRV), 30. 11. 2026.

Alat `prototip.mjs` (`.github`, `scripts/lokalno`) uspoređuje vidljive tekstove tri Danielova prototipa iz `docs/prototip` s aplikacijom: editor, početnu studenta (S-02) i početnu nastavnika (N-01). Aplikacija je radila s lažnim poslužiteljem, na izmišljenim e2e vektorima. Prvi prolaz je izdvojio 15 skupina tekstova kojih „nema”. Ovdje je za svaku skupinu provjereno u kodu postoji li funkcija ili stvarno nedostaje. Svi podaci su izmišljeni, a naslovi primjera radova iz prototipa namjerno nisu prepisani.

Oznake:
- **(a)** postoji, na drugom mjestu ili pod drugim tekstom;
- **(b)** namjerno izostavljeno;
- **(c)** nedostaje, a ruta SRV-a postoji ili nije potrebna (samo WEB);
- **(d)** nedostaje i treba SRV;
- **(e)** nova funkcija, dolazi nakon F4.

## Sažetak

- Nijedna stavka nije (d) ni (e). Ne treba ni nova ruta SRV-a ni migracija, i nijedna stavka nije kritična.
- Većina „razlika” je ograničenje usporedbe tekstova, iz tri razloga:
  - funkcija je u izborniku, iza prečaca ili na stranici kolegija;
  - oznaka je drugačija;
  - gumb vidi samo nositelj kolegija, a lažni podaci imaju ulogu suradnika.
- Alat je prvi prolaz brojao samo `aria-label` gdje postoji, a ne vidljivi tekst. Zato su kao nedostajući ispali i gumbi koji se vide, npr. „Predaje” i „Nastavni tim i grupe”. Ispravak je u `.github` (`prototip.mjs`: broji i oznaku i vidljivi tekst).
- Stvaran posao su četiri male stavke WEB-a: dvije su tekst (8 i 15), dvije su gumbi na traci editora (3 i 4). Uz to idu dvije Danielove odluke o izrazu (10 i 1) i dva zastarjela retka u dokumentaciji.

| Zaslon | Prvi prolaz | Nakon ispravka alata |
|---|---|---|
| Editor | 63 % (17/27) | 60 % (18/30) |
| Student, početna | 63 % (15/24) | 66 % (19/29) |
| Nastavnik, početna | 36 % (10/28) | 50 % (15/30) |

Nakon ispravka alat broji i oznake, pa ima više tekstova za usporedbu. Udio zato nije izravno usporediv s prvim prolazom.

## Editor

| # | Stavka | Oznaka | Dokaz | Prijedlog |
|---|---|---|---|---|
| 1 | „Preskoči na tekst rada” | (a) | Poveznica za preskakanje je u `packages/app/app/layout.tsx` i glasi „Preskoči na sadržaj” (`locales/hr.ts`). WCAG 2.4.1 je zadovoljen (`wcag-rucno-2611.md`). | Ostaviti. Točan tekst i cilj na listu samo ako Daniel želi. |
| 2 | „Kako vidi nastavnik” | (a) | Prekidač „Pisanje / Kako vidi nastavnik” je u `ShellView`. Ruta je `/aplikacija/rad/<id>/nastavnik` (`host/student/work/teacher-view/`). Prikazuje se samo u varijanti rada „puno”. | Ništa. Redak EDI-70 u `pregled-funkcija-f4.md` još piše „FALI” i treba ga ispraviti. |
| 3 | Traka: stil odlomka, fraze, za provjeru, više | (a) | `host/editor/toolbar/messages.hr.ts` (`blockStyle`, „Više”). Fraze i „Za provjeru [?]” su u izborniku Umetni i u naredbi `/` (`StudentToolbar.tsx`). | Ništa. |
| 3 | Traka: „Izvor +” i „Komentar” | (c), samo WEB | Funkcije postoje: Umetni › Navod / Novi izvor i `@` izvori, a komentar ide preko Ctrl+Alt+M, izbornika i kartice Komentari. Brzi alati `cite` i `comment` su skriveni (`HIDDEN_QUICK_TOOLS`), jer birač navoda još nije gotov. | Vidljiv gumb na traci, uz postojeću radnju. Posao je WEB, `host/editor/toolbar/`, i nije kritičan. U specu je (`nove-funkcije-2-radni-prostor-editor.md`, EDI-65), pa ide prije F4. |
| 4 | „Mirni način” | (c), samo WEB | Radi preko Ctrl+. i palete naredbi (`src/components/editor/layout-prefs/focus-mode.ts`, slušatelj u `EditorPanelLayout`, koji se montira kroz `EditorPageWork`). Opis alata postoji (`toolbar/tool-tip.ts`), ali gumba na traci nema. | Gumb „◎” na traci koji šalje postojeći događaj. Posao je WEB i nije kritičan. U specu je (`nove-funkcije-2…`, PM2-51), pa ide prije F4. |

## Student, početna

| # | Stavka | Oznaka | Dokaz | Prijedlog |
|---|---|---|---|---|
| 5 | Obavijesti s brojem nepročitanih | (a) | Zvonce je u ljusci (`host/shell/notifications/ShellNotifications.tsx`) i ima tekst „Obavijesti, nepročitanih: N”. SRV ima `notifications.list.get` i `notifications.read.post`. | Ništa. Tekst se po želji može uskladiti s prototipom. |
| 6 | „Poredak zadataka” (po roku / po kolegiju) | (a) | `host/student/home/HomePage.tsx` sadrži `SegmentedControl` „Po roku / Po kolegiju”. Oznaka skupine je „Poredak”. | Ništa. Oznaku po želji promijeniti u „Poredak zadataka”. |
| 7 | „Otvori rad”, „Pročitaj upute”, „Predano” | (a) | `host/student/home/messages.hr.ts` (`openWork`, `readNotice`, `submitted`). Radnja se bira po vrsti retka. | Ništa. |
| 8 | „Ductura, studentska početna” | (c), samo WEB | Riječ je o `aria-label` logotipa. Paket `ui` ima točan tekst (`side-shell/messages.hr.ts`), ali ga host nadjačava s „Ductura, moji zadaci” (`packages/app/src/text.ts`, `homeLabelStudent`). | Ispraviti jedan tekst, uz engleski u `i18n/messages.en.ts` i test. Posao je WEB, veličine XS. Isti posao uz stavku 15. |

## Nastavnik, početna

| # | Stavka | Oznaka | Dokaz | Prijedlog |
|---|---|---|---|---|
| 9 | „Nastavni tim i grupe” | (a) | Na kartici kolegija postoji gumb, a stranica je `/aplikacija/nastavnik/kolegiji/<id>/studenti` (`host/teacher/teaching-team/`). | Ništa. |
| 10 | „Dodaj zadatak”, „Uredi (nova verzija)”, „Kopiraj zadatak” | (a) | Gumbi su na kartici (`host/teacher/assignment-card/`). Kopiranje se zove „Dupliciraj zadatak” (`assignment-card` i `assignment-copy/messages.hr.ts`), a SRV ima `teacher.assignment-copy.post`. | Ostaje „Dupliciraj zadatak”, dakle (b): PRODUCT.md §5 (D-59) u sučelju dopušta „kopir-” samo u radnjama s navodom, a skener zabranjenih izraza to provjerava. Daniel, 30. 11. |
| 11 | „Produljenje roka” | (a) | Na kartici je „Produljenje roka…”, a stranica je `/aplikacija/nastavnik/zadatak/<id>/produljenje`. SRV ima `teacher.deadline-extension.post`. | Ništa. |
| 12 | „Izvoz za Merlin” | (a) | Na kartici je „Izvoz za Merlin…”, a stranica je `/aplikacija/nastavnik/zadatak/<id>/merlin`. SRV ima rute `teacher.merlin-*`. | Ništa. |
| 13 | „Novi kod za upis”, „Opozovi kod” | (a) | Gumbi su u `assignment-card/AssignmentCards.tsx` i vidi ih samo nositelj kolegija, dok suradnik vidi „Izdaje nositelj kolegija.” Lažni podaci usporedbe imaju ulogu suradnika. SRV ima `institution.enrollment-code*`. | Ništa. U alatu dodati par s ulogom nositelja. |
| 14 | „Predaje”, „Brz put kroz radove” | (a) | Gumbi su na kartici zadatka i vide se na snimci. Stranica je `host/teacher/n05/FastPathPage.tsx`. Kao nedostajuće su ih javile samo oznake u prvom prolazu alata. | Ništa. |
| 15 | „Ductura, nastavnička početna” | (c), samo WEB | Kao 8: host ima „Ductura, moji kolegiji” (`text.ts`, `homeLabelTeacher`). | Isti posao kao 8. Provjeriti i `homeLabelAdmin`. Dosadašnja oznaka došla je iz WEB-NASLOVI-SVE (27. 11.). Daniel je 30. 11. odlučio da vrijedi prototip (WEB#1300). |

## Prijedlog zadataka

Ništa od ovoga ne dira autentikaciju, sesije, prava, migracije, evidenciju ni predaju.

1. **WEB, XS:** oznake logotipa „studentska početna” i „nastavnička početna” prema `ui` i prototipu (stavke 8 i 15).
2. **WEB, S:** gumbi „Mirni način”, „Izvor +” i „Komentar” na traci editora, uz postojeće radnje (stavke 3 i 4). „Izvor +” ovisi o biraču navoda.
3. **Dokumentacija:** retci EDI-70 u `pregled-funkcija-f4.md` i E-0 u `paritet-student-2.md`.
4. **Stavka 10 ostaje „Dupliciraj zadatak”** zbog PRODUCT.md §5 (Daniel, 30. 11.). Odluka o tekstu poveznice za preskakanje (stavka 1) nije obavezna.
5. **Alat, `.github`:** `prototip.mjs` broji i oznaku i vidljivi tekst. Sljedeći korak je par nastavnika s ulogom nositelja.
