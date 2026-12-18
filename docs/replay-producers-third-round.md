# Treći frontend krug: nastavak prihvata i čitanje namjera vraćanja

## Odluka i prethodni krugovi

Vlasnik je 15. prosinca 2026. odgovorom „Može” odobrio prethodno predstavljeni novi ugovor i treći neovisni frontend pregled/QA za #2199. Odluka obuhvaća čuvanje stvarno primljenog kasnog odgovora tijekom privremene zauzetosti editora, ciljano čitanje vremena namjera i deterministički test kašnjenja. Izgled koji su dovršile druge sesije ostaje sačuvan, a staging ugašen. Odobreno je dovršavanje popravaka, ne preskakanje CI-ja ili neovisnih pregleda.

| Krug | Head | Stvarni ishod |
| --- | --- | --- |
| Prvi | `c74927a89b8abe9de91cf29759f716a05d8016ad` | [Reviewer FAIL](https://github.com/ductura/Institution_front_web_chrome/pull/2199#issuecomment-7735516918): kasni prihvat bez primjene. [QA BLOCK](https://github.com/ductura/Institution_front_web_chrome/pull/2199#issuecomment-7735545101): tada nepotpun vizualni dokaz. |
| Drugi | `94b568ca6a5f47116890c3032c3544fc9a0a13f7` | [Reviewer FAIL](https://github.com/ductura/Institution_front_web_chrome/pull/2199#issuecomment-7744262409): nepotrebno čitanje povijesti i nestabilan test. [QA FAIL](https://github.com/ductura/Institution_front_web_chrome/pull/2199#issuecomment-7744263286): valjan A-odgovor ostaje neprimijenjen dok B privremeno drži editor. |

Novi ugovor prethodi trećem popravku prema ENGINEERING_SYSTEM §14.6. Izvorni nalazi i zaključci ostaju neizmijenjeni. Ovaj dokument nije neovisni verdict ni dokaz izvršenja novog testa.

## Invarijante

**Prihvat:** već primljen i potpuno provjeren odgovor ostaje dostupan dok isti editor privremeno koristi druga izolirana radnja ili pretpregled. Nakon oslobađanja smije se primijeniti najviše jednom, kroz novu izolaciju i postojeći potpisani put, uz istu prijavu, rad, vlasništvo editora i cijelu izvornu potvrđenu granicu te bez stvarne promjene dokumenta u međuvremenu.

**Čitanje namjera:** provjerava se isto atomsko stanje pod postojećom ogradom odjave, ali iz povijesti vremena učitavaju se samo segmenti koje namjere navode. Bez namjera nema čitanja vremenskih zapisa. Provjere sheme, konzistentnosti, redoslijeda, dokumenta i potvrde ostaju obvezne.

## Mjesta i stvarni pozivatelji

- `packages/app/src/host/editor/comments/CommentsHost.tsx`: studentove kartice prijedloga i prijedlog uz komentar, zajednički `decideSuggestion`.
- `src/components/editor/isolated-edit.ts`: postojeći recorder, journal, izolacija i čekanje točne potvrde; `LocalDocument.tsx` pruža identitet živog editora i evidencijske sesije.
- `packages/editor-core/src/journal/atomic-dexie-journal.ts`: `readRestoreIntents`, stvarno pozvan iz `EvidenceSession.retryRestores` nakon potpisanih potvrda, uključujući obično pisanje.
- Regresije u `isolated-edit.test.ts`, `atomic-dexie-journal.restores.test.ts` i sistemski scenarij `reprodukcija-prijedlog-vracanje.sistem.ts`; uski fixturei prate isti interni API.

## Predviđeno ponašanje

Izvorni kontekst trajno istječe nakon postojećih 20 sekundi i oslobađa editor. Ne produžuje mu se valjanost. Primljeni odgovor može zatražiti novu izolaciju vezanu uz izvorni životni vijek editora/evidencije. Tijekom čekanja druga radnja ili pretpregled ne dobiva naknadni upis u svoju izolaciju.

Čuva se jedan originalni HTTP zahtjev i njegov stvarni odgovor. Nema ponovnog accept POST-a ni rekonstrukcije iz stanja `accepted`. Nema globalnog reda HTTP odluka koji bi blokirao druge kartice iza odgovora koji nikada ne dolazi.

Ponovni ulaz provjerava puni kanonski dokument, broj revizije, hash segmenta, lokalni slijed, prijavu, rad, editor i istu evidencijsku sesiju. Ponovno gradi plan i očekivani odgovor. Provjere se ponavljaju nakon asinkronih koraka. Promatrač pamti pisanje, pridodane transakcije i pisanje pa Undo; sami odabir i fokus ne znače promjenu dokumenta. Ako je transakcija već primijenjena, ne smije se ponoviti ni kada potvrda još čeka.

Čekanje prestaje odjavom, promjenom rada/editora/evidencijske sesije, gubitkom prava pisanja, predajom ili uništenjem editora. Privremeni pretpregled iste instance nije odjava. Odobreni nastavak ne može se prenijeti na novu, pa ni sadržajno jednaku reviziju.

Journal zadržava istu readonly transakciju nad postojećih šest tablica i provjerava ogradu odjave, konzistentnost i shemu prije praznog povrata. Neprazne namjere prvo se validiraju, pa se dohvaćaju samo njihovi hashovi. Dohvat po primarnom ključu izričito provjerava `documentId` i `segmentHash`, uz postojeće redoslijede, događaje, pending retke i potvrđene revizije. Nema migracije, brisanja povijesti ili popuštanja provjera.

## Regresijska matrica i što može oboriti QA

| Ulaz | Obvezan ishod / mjesto provjere |
| --- | --- |
| A istekne; B drži izolaciju; stigne A; B završi 409 ili transportnom pogreškom | A se poslije oslobađanja primijeni jednom na nepromijenjenoj granici. Po jedan accept POST za A i B; `isolated-edit.test.ts`. |
| B promijeni dokument, uključujući kasniji Undo | A se odbija; `isolated-edit.test.ts`. |
| B istekne, A se primijeni, B kasnije odgovori | B ne može prepisati novu granicu; `isolated-edit.test.ts`. |
| Odjava ili zamjena rada, editora ili evidencije | Nema primjene nakon kasnog oslobađanja; `isolated-edit.test.ts`. |
| Pretpregled prije ili tijekom nove provjere | Nema upisa pod blokadom; odgovor se ne gubi samo zbog pretpregleda; `isolated-edit.test.ts`. |
| Jednaki bajtovi uz drugu reviziju, segment ili slijed; pogrešan odgovor/potpis | Nema lažnog potvrđenog uspjeha; `isolated-edit.test.ts`. |
| Offline nakon primitka valjanog odgovora | Jedna lokalna promjena, pending do točne potvrde, bez novog POST-a; `isolated-edit.test.ts`. |
| Ponovljena oslobađanja i drugi editor | Najviše jedna primjena, bez globalnog blokiranja; `isolated-edit.test.ts`. |
| Obično pisanje bez namjera; jedna stara namjera uz dugu povijest | Stvarno učitano 0 odnosno 1 potrebno vrijeme segmenta; `atomic-dexie-journal.restores.test.ts`. |
| Prazne namjere uz odjavu ili oštećenu pohranu | Postojeće odbijanje i dalje vrijedi; `atomic-dexie-journal.restores.test.ts`. |
| Timing drugog dokumenta, nedostajući ili oštećen timing | `incomplete_store`, bez gubitka namjere; `atomic-dexie-journal.restores.test.ts`. |
| Stvarni prijedlozi A/B, prihvat, vraćanje i kasnije pisanje | Točna nova potvrđena revizija i isti događaji kroz studentsku i nastavničku reprodukciju; sistemski test. |

Test kašnjenja kontrolira samo namjerni istek prve odluke; ne skraćuje stvarnu provjeru potpisa na 20 ms i ne zamjenjuje očekivanje `ok` slabijim `ok | pending`. Mjerenje journala broji stvarno pročitane retke. Provjera kroz `EvidenceSession` mora imati `recordRestore` adapter i čekati završetak čitača jer `settled()` ne čeka `restoreFlight`.

## Poznate granice i izgled

Odobreni opseg čuva stvarno primljen odgovor u istom životnom vijeku otvorenog rada. Ne dodaje serversku rekonstrukciju trajno izgubljenog odgovora ili odgovora izgubljenog ponovnim učitavanjem stranice. To bi zahtijevalo zaseban serverski ugovor. Lokalno primijenjena promjena bez točne potpisane potvrde ostaje pending.

Referenca izgleda je aktualna reprodukcija drugih sesija, uključujući spojeni #2268 (6.8), uz njihove novije promjene. Ovaj funkcionalni popravak čuva CSS, raspored, palete i kontrole. Stari CI i snimke kompozicije 331/main357 nisu dokaz nove kompozicije. Novi dokaz mora jasno navesti stvarno izvršeni head i main.

Spajanje ostaje uvjetovano redovnim CI-jem i stvarnim neovisnim reviewer/QA PASS-ovima na konačnom headu. Autorski podagenti nisu taj par. Staging i automatska objava ostaju ugašeni.
