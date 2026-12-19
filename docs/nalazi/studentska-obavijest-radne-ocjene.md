# Studentska obavijest: rubrike i radne ocjene

Zadatak vlasnika, 14. prosinca 2026.: provjeriti stvarne mogućnosti, uskladiti hrvatske i engleske tekstove, aktivne prototipove i testove te očuvati pravila potvrđivanja. Izmjene se ne spajaju bez odobrenja.

## Ugovor prije izmjene

- **Invarijanta:** tekst točno razlikuje privatne radne zapise, kriterije rubrike, objavljenu procjenu i radnu ocjenu; potvrda i dalje vrijedi za istu verziju zadatka i šalje otisak prikazanog predloška.
- **Mjesta:** `locales/{hr,en}.ts`, `src/lib/i18n/messages.{hr,en}.ts`, `packages/app/src/host/student/i18n/messages.hr.ts`, aktivni studentski prototipi i inventari u ovom repozitoriju i `ductura/.github`, verzija predloška na klijentu i u `Institution_server`.
- **Stvarni pozivatelji:** `AssignmentNotice`, `HostNotice`, `readStudentNotice`, `acknowledgeNotice`; poslužiteljski `student-notice` i `institution-acknowledgment`.
- **Poznate granice:** ne mijenjaju se prava, migracije, potvrđivanje, rokovi ni objava ocjena. Lokalni testovi s izmišljenim podacima nisu potvrda izvršene objave na udaljenoj bazi.
- **Istodobnost:** neusklađene verzije klijenta i poslužitelja ostaju odbijene; zahtjev otvoren prije promjene verzije predloška ne smije potvrditi novi tekst. Oba dijela treba isporučiti zajedno.
- **Što bi ovaj PR moglo oboriti na QA-i?:** stara tvrdnja ostane u host katalogu ili prototipu; nova formulacija obeća privatne bilješke ili službenu ocjenu; stari otisak prihvati novi tekst; ranija potvrda iste verzije zadatka neopravdano se izbriše.

## Provjereno polazište

Frontend: `18b134a37ff94de66a102c115a6a28e2afdce3e3`.
Poslužitelj: `5b4aa35c2d9361c3e046ac7d08897d9dd18a83b5`.
Aktivni prototipi u `ductura/.github`: `3fef9be0175d3da8fe34e6f4a755dde991e60fba`.

[PR #2223](https://github.com/ductura/Institution_front_web_chrome/pull/2223) je pri provjeri otvoren. Dodaje jedan test u `grade-publication.dom.test.ts`; opis navodi 85 uspješnih testova uz simulirane odgovore poslužitelja. Implementacija rubrika i radnih ocjena već postoji na navedenom mainu.

## Što implementacija podržava

| Mogućnost | Ponašanje | Izvor u aplikaciji |
| --- | --- | --- |
| Rubrika zadatka | Student vidi postavljene kriterije i opise njihovih razina. | `packages/app/src/host/student/rubric/RubricCard.tsx`, `read.ts` |
| Procjena rada | Nastavnik objavljuje odabrane razine i/ili obrazloženje; privatne bilješke uz kriterije ne ulaze u objavu. | `packages/app/src/host/teacher/work/rubric/AssessmentPublication.tsx`, `packages/app/src/host/student/rubric/PublishedAssessment.tsx` |
| Radna ocjena | Dostupna za predani rad koji se ocjenjuje; student vidi posljednju objavljenu vrijednost, čak i kad postoji noviji nacrt. | `WorkGrade.tsx`, `work-grade-port.ts`, `StudentGrade.tsx`, `grade-read.ts` u mapama rubrika |
| Preduvjet objave ocjene | Mora postojati objavljena procjena, koja može sadržavati razine bez tekstualnog obrazloženja. | `Institution_server/server/database/work-rubric/grade.ts`, `db/main/migrations/20261222250000_work_grade_points.sql` |
| Službena ocjena | Radna ocjena nije konačna; službena ocjena vodi se u ISVU-u. | `packages/app/src/host/student/rubric/messages.hr.ts`, poslužiteljski odgovor `official: false` |
| Nacrt izvješća | Provjerom nije pronađena implementacija nastavničkog nacrta izvješća. Postojeće ograničenje ostaje odvojeno od rubrike. | Pretraga produkcijskih mapa frontenda i poslužitelja |

Metapodaci isporuke pokazivali su frontend staging na `18b134a37ff94de66a102c115a6a28e2afdce3e3` i aktivni demo poslužitelj na `1fc731d6f8cc1b0960122afec1b5cbc5070cfbf6`. Datoteke njegovih ruta rubrika i ocjena, DB adaptera i relevantnih migracija jednake su onima pregledanog serverskog maina. To nije dokaz da je provjeren stvarni ciklus objave u udaljenoj bazi: prijavljena objava ocjene na stagingu i stanje primijenjenih migracija nisu provjereni.

## Promjene teksta i testova

Svih pet kataloga razdvaja privatne radne zapise, rubriku i radnu ocjenu. Dvije nove stavke istog popisa automatski prikazuju postojeće komponente; raspored i logika potvrđivanja nisu promijenjeni. Engleski tekst nosi isto značenje. Oba aktivna HTML prototipa imaju točno isti hrvatski tekst, a inventari više ne tvrde da objave ocjena nema.

Poruka za HTTP 409 govori da se obavijest promijenila. Više ne tvrdi da je nastavnik nužno objavio novu verziju zadatka, jer isti odgovor pokriva i promjenu predloška.

Copy test provjerava stvarnu dostupnost i ograničenja, podudarnost kataloga i prototipa te otiske triju novih odlomaka u oba jezika uz predložak 2. Broj tekstualnih vrijednosti u postojećem skeneru povećan je za dva nova ključa; skeniranje nije izuzeto ni oslabljeno. Generirani klijentski primjeri (`migration-contract-vectors.generated.json`) ponovno su generirani iz poslužitelja nakon #1680 i navode predložak 2; ručno nisu mijenjani. Testovi i lažni poslužitelj koriste ih bez nadjačavanja verzije, a izričiti negativni testovi i dalje šalju 1 i nepoznatu buduću verziju.

## Dosadašnje provjere

| Provjera | Rezultat |
| --- | --- |
| Tekst obavijesti, otisci, stanje potvrđivanja i oznake čitanja | 103 testa prolaze u 8 datoteka. |
| Klijentsko čitanje obavijesti i neusklađene verzije | 16 testova prolazi. |
| Host, rubrike, radne ocjene, prva obavijest i jezični paritet | 98 testova prolazi u 17 datoteka. |
| Zajednički prijevodi i paritet | 44 testa prolaze u 2 datoteke. Ranije izuzeti test cijelog engleskog kataloga nije mijenjan; novi engleski odlomci provjereni su copy testom i skenerom. |
| Skener izraza sučelja | Svih 647 testova prolazi, uključujući oba aktivna locale kataloga. |
| Ponovljena provjera PR-a #2223 | Svih 85 testova rubrika prolazi s njegovim izvornim dodatnim testom. Test je privremeno učitan radi provjere i nije uključen u ovu promjenu. Taj se broj preklapa s redom host/rubrike i ne zbraja se kao zaseban skup. |
| Tipovi izmijenjenih kataloga, copy testova i otiska | Ciljana stroga provjera prolazi. |
| Tipovi izmijenjenih E2E datoteka i zadanih odgovora | Ciljana stroga provjera prolazi. |
| Provjera hrvatskog teksta i crta | `tekst-lint` i `crta-lint` prolaze bez novih nalaza. |
| Prateća promjena poslužitelja | 111 ciljanih testova prolazi; ESLint prolazi. Pojedinosti su u njegovu `docs/NOTICE_TEMPLATE_V2.md`. |
| Aktivni `.github` prototip | Samotest i sintaksa svih 6 inline skripti prolaze; kontrole potvrđivanja ostale su iste. |
| Aktivni frontend prototip u pregledniku | Sve 4 kombinacije širine 1440/400 px i svijetle/tamne teme prolaze provjeru točnog teksta, vodoravnog prelijevanja i potvrđivanja kućicom. Korišteni su zamjenski fontovi; nema provjere API spremanja. |
| Stvarna aplikacija u pregledniku | Nije dovršeno: razvojni poslužitelj prekida se tijekom učitavanja. Nema potvrđenog aplikacijskog E2E/axe rezultata ni uporabljivih snimki stvarne aplikacije. |
| Neovisni pregled koda | Bez preostalih konkretnih nalaza nakon ispravka aktivne verzije u podržanom lokalnom probnom poslužitelju. |

Puna provjera tipova prekinuta je u ovom okruženju izlazom 137 i nije potvrđena kao prolaz. Stvarni PostgreSQL za prateće testove nije dostupan na `127.0.0.1:54329`; postojeći i dva nova testna slučaja trebaju izvršavanje u dostupnom lokalnom stogu ili CI-ju. GitHub CI nije pokrenut za ove lokalne izmjene. Ništa nije poslano na GitHub niti spojeno.

## Vizualni ugovor

Zadržavaju se raspored, stilovi i potvrđivanje postojeće obavijesti. Vlasnik je zatražio usklađivanje teksta: privatni zapisi, objava procjene prema rubrici i radna ocjena dobivaju odvojene stavke postojećeg popisa. Aktivna referenca je `docs/prototip/Ductura_student.html`, ekran E-6. Povijesne reference u `docs/design/reference/m2-student-reference` i arhivi `ductura/.github/docs/ductus` ostaju neizmijenjene i nisu mjerodavne za aktualnu formulaciju.

Planirana provjera stvarne rute obavijesti s izmišljenim zadatkom nije dovršena zbog prekida lokalnog razvojnog poslužitelja. Ne računa se kao uspješan E2E rezultat. Zasebno je aktivni frontend HTML prototip provjeren na širinama 1440 i 400 CSS px, u svijetloj i tamnoj temi: točan tekst, odsutnost vodoravnog prelijevanja, blokada bez označene kućice, ponovno blokiranje nakon uklanjanja oznake i prijelaz u prototip rada nakon izričitog potvrđivanja. Sve četiri kombinacije prolaze. Snimke prikazuju cijeli sadržaj uz proširenu visinu prozora i zamjenske fontove, ne API spremanje ni ponašanje svih elemenata pri pomicanju u uobičajenoj visini.

Host obavijesti trenutačno izravno koristi hrvatski katalog; provjera engleskog teksta obuhvaća postojeće engleske kataloge, a ne novu lokalizaciju hosta. Stvarni UI, axe scenarij, stvarni API tok potvrde i HR/EN snimke aplikacije ostaju neprovjereni u pregledniku.

## Verzija predloška i isporuka

Novi tekst je predložak **2**. Poslužiteljski `server/domain/notice/fingerprint.ts` i `server/institution/acknowledgment-body.ts` moraju biti 2 zajedno s klijentskim `NOTICE_TEMPLATE_VERSION`.

Postojeće potvrde ostaju vezane uz istu verziju zadatka, s izvornim otiskom i vremenom. Ne prepisuju se i ne brišu. Nova verzija zadatka i dalje traži novu potvrdu. Otvaranje obavijesti ne stvara potvrdu, a editor i slanje zapisa čekaju uspješan odgovor poslužitelja.

Klijent s predloškom 2 odbija poslužiteljski predložak 1, jednako kao nepoznatu buduću verziju. Stari otvoreni klijent ne može novim poslužiteljem potvrditi otisak predloška 1. Isporuka zahtijeva usklađen frontend i poslužitelj te ponovno učitavanje starog klijenta; nema jednostranog uključivanja ni prihvaćanja obaju otisaka za isti prikaz.
