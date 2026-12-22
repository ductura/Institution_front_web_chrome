# Studentski paket: sat, glas, reprodukcija, konzultacije, usporedba (STUD-8)

Stanje koda: WEB `main` @ `83ccde1`, SRV `main` @ `68af6dc`, 22. prosinca 2026. Pregled je rađen čitanjem koda, bez klikanja u pregledniku.

Paket je izvor oglednog rada u `packages/app/public/ogledni-rad/` (`tools.js`, `app.js`, `review.js`). Uspoređen je s editorom u radu na kolegiju (`packages/app/src/host/student/WorkEditorPage.tsx`). Popis obuhvaća samo pet navedenih funkcija.

## Zaključak

Svih pet funkcija već postoji u radu na kolegiju, neke samo djelomično. **Nijedna preostala stavka ne traži novu SRV rutu.**

| Funkcija | U paketu | Kod nas | Što nedostaje |
| --- | --- | --- | --- |
| Sat | „Vrijeme za pisanje”: minute, „Sakrij panele”, odbrojavanje u naslovu kartice | `editor/dialogs-b/DialogsBHost.tsx`, naredba u „Pronađi alat” | Ništa bitno. Raspon je 1 do 240 min (paket 1 do 180). Odbrojavanje se u oba gubi osvježavanjem. |
| Glas: čitanje naglas | Odabir, odlomak, cijeli rad; glas, brzina, pauza; samo lokalni hrvatski glasovi | `editor/read-aloud/` s istim opsezima i kontrolama | Studentski prikaz ne gleda je li glas lokalan (G1). |
| Glas: diktiranje | Prepoznavanje govora u pregledniku | SRV `work.dictation.post` (zadano isključeno); WEB ne nudi „Diktiraj” | Već dodijeljeno: DIKTAT-GOVOR-WEB-LOGIKA. Nema novog prijedloga. |
| Reprodukcija | Listanje poslanih kopija: prethodna, pokreni, sljedeća | Reprodukcija zapisanih promjena: gornja traka, odabrani odlomak, „Povijest rada” po verziji | Ništa za dodati. Poveznica u gornjoj traci stoji samo na nepredanom tekstualnom radu. |
| Konzultacije | Zapisnici s „Sljedećim rokom”, „Pitaj za termin”, dijalog | Termini (`work.consultation-slots.*`), zapisnici s potvrdom studenta (`work.consultation-records.*`), dogovoreni zadaci | Student ne vidi rok dogovorenog zadatka (K1). Zapisnici se otvaraju u bočnoj ploči, ne u dijalogu (K2). |
| Usporedba | Dvije poslane verzije, „Prije” i „Poslije” | `VersionComparison` s izborom „od” i „do” (kartica Mentor), usporedba u „Povijesti rada”, `work.compare.get` | Ništa. |

## Prijedlog za red.json

Procjena je veličina izmjene (redci koda bez testova), ne trajanje. Sve tri stavke su samo WEB, rizik `standard`.

### G1 · STUD-GLAS-LOKALNI · oko 30 redaka

- **Sada:** `voiceChoices` (`editor/ogl-alati/voice-store.ts`) i `pickVoice` (`editor/read-aloud/support.ts`) biraju samo po jeziku. Preglednik može ponuditi mrežni glas, pa tekst rada tada obrađuje njegov pružatelj. Paket i nastavnikov `teacher/n06/TeacherReadAloud.tsx` filtriraju po `localService`.
- **Zadatak:** nuditi i koristiti samo lokalne hrvatske glasove; bez njega pokazati poruku kao u paketu. Isto vrijedi kad hrvatskog glasa uopće nema, a sada se čita zadanim glasom preglednika.
- **Treba odluka:** na uređajima bez lokalnog hrvatskog glasa čitanje naglas više neće raditi.
- **SRV:** nema.

### K1 · STUD-KONZULTACIJE-ROKOVI · oko 80 redaka

- **Sada:** paket uz zapisnik pokazuje „rok”. Naš zapisnik nema to polje, ali dogovoreni zadaci imaju `dueOn`. Student ih vidi samo u pripremi za konzultacije, kao tekst i oznaku je li obavljeno (`editor/mentor/prep-model.ts`).
- **Zadatak:** ispod svakog zapisnika u `work/consult/ConsultRecords.tsx` prikazati njegove zadatke s rokom i stanjem, samo za čitanje. Neuspjelo čitanje nije „nema zadataka”.
- **SRV:** nema nove rute. `work.consultation-tasks.get` već vraća `dueOn` i nalazi se u WEB izvatku.

### K2 · STUD-KONZULTACIJE-DIJALOG · oko 60 redaka

- **Sada:** naredba „Zapisnici konzultacija” otvara bočnu ploču (`commands/palette-sample-b.ts`).
- **Zadatak:** otvoriti dijalog kao u paketu, s istim `ConsultRecords`. Ima smisla ako i ovaj dijalog spada u zahtjev od 13. 12. da skočni prozori izgledaju kao u paketu; STUD-6 ga ne navodi.
- **SRV:** nema.

## Napomene

- Izbor glasa i brzina čitanja pamte se na uređaju (`localStorage`). Oznaka glasa vrijedi samo na tom uređaju, pa se ne predlaže poslužiteljska postavka.
- Glasovni komentari (`work.voice-comments.*` na SRV-u) nisu dio studentskog paketa i nisu procjenjivani.
