# Zapisivanje vraćanja i prihvaćenih prijedloga

Vlasnik je 14. prosinca 2026. odobrio spajanje pripremljene reprodukcije i dovršavanje preostalog puta spremanja. Ovaj nastavak povezuje stvarne postupke u editoru s oznakama koje zajednički reproduktor već provjerava i prikazuje. Tri palete i kontrole reprodukcije ostaju zajedničke studentu i nastavniku.

Vlasnik je 15. prosinca izričito zadržao izgled koji su druge sesije dovršile u mainu: „E, vizualno nemoj ništa mijenajti, njihov vizual mi je top.” Početna referenca bila je main `439f42819ed820e77ea8044d84d80ed6b1e60035`; druge su sesije potom spojile i reprodukciju 6.8 kroz #2268. Aktualni izgled i njihove novije promjene ostaju referenca. Ispravak zakašnjelog prihvata ne mijenja CSS, raspored, palete, prikaze reprodukcije ni tekst sučelja. Nova provjera mora navesti stvarno izvršenu kompoziciju; ranije snimke i CI nisu dokaz kasnijeg maina. Staging ostaje pauziran.

Nakon drugog stvarnog neovisnog pregleda vlasnik je 15. prosinca odobrio [novi ugovor i treći frontend krug](replay-producers-third-round.md). On precizira nastavak već primljenog odgovora dok drugi prijedlog ili pretpregled privremeno koristi isti editor, ciljano čitanje namjera vraćanja i deterministički test kašnjenja. Prethodni FAIL/BLOCK izvještaji ostaju sačuvani. Treći krug nije završen samom pripremom ugovora.

## Stanje serverske ovisnosti

[Serverski PR #1677](https://github.com/ductura/Institution_server/pull/1677) spojen je 14. prosinca 2026. kao `38a8af352d326dee5c6f17d45ec4de049cf6e64e`; njegov [main CI](https://github.com/ductura/Institution_server/actions/runs/49390383362) prolazi. `e2e/sistem/pins.json` upućuje na taj stvarni spojeni commit. Stablo je jednako neovisno pregledanom i testiranom `fe25fc45…`; serverski neovisni review i QA ne zamjenjuju zasebne frontend provjere.

Za aktivnu objavu trebaju sve tri nove migracije: `20261223880000` za točnu potpisanu reviziju vraćanja, `20261223890000` za podržane segmente prijedloga i `20261223900000` za javnu oznaku tek nakon potpisa upravo povezane revizije. Spajanje koda i promjena testnog pina sami ne primjenjuju migracije niti objavljuju staging.

## Jedna primjena, jedna potvrđena revizija

`LocalDocument` pruža `IsolatedEdit`. Postupak prvo zatvara i potvrđuje prethodno pisanje, a tijekom odluke blokira druge promjene dokumenta. Odabrana promjena prolazi kroz postojeći ProseMirror, recorder, lokalni journal, slanje i provjeru potpisane potvrde. Granice se uzimaju iz tog puta, ne iz popisa verzija ili posljednjeg prikaza statusa.

Ako server kasni, čekanje ostaje vezano uz hash i reviziju te konkretne promjene. Kasnije pisanje ne može potvrditi stariju operaciju. Promjena prijave, rada, vlasništva nad editorom ili zatvaranje predajom prekidaju primjenu. Dodatna promjena koju dodatak editora proizvede tijekom postupka mora se spremiti, ali ne smije dobiti neistinitu potvrdu da odgovara traženoj točnoj izmjeni.

Granica se zatvara sinkrono u recorderu, prije prvog asinkronog čitanja journala. Zato privremeni prekid lokalnog čitanja ili zapisivanja ne može spojiti posebnu promjenu s kasnijim tipkanjem. Postojeće ograničenje veličine i broja događaja, slijed, izvori i hashovi ostaju isti; obične promjene bez te granice nastavljaju se grupirati kao prije.

Čekanje odluke ograničeno je na 20 sekundi. Nakon isteka editor se oslobađa, a kontekst odluke odbija zakašnjeli pokušaj primjene. Privremeni pretpregled čuva slušač točne potvrde i ne predstavlja odjavu; nakon povratka u isti rad može se nastaviti pisati.

Kartica prijedloga čuva isti već poslani zahtjev dok njegov odgovor još putuje. Valjani zakašnjeli odgovor može pokrenuti novu izolaciju samo u istom editoru i prijavi, bez ijedne promjene dokumenta u međuvremenu, uz istovjetne kanonske bajtove, reviziju, hash segmenta i lokalni slijed. Pisanje pa poništavanje također onemogućuje tu primjenu. Novi kontekst ponovno gradi transakciju i provjerava cijeli odgovor prema izvornoj i ponovno izračunatoj zamjeni. Stari kontekst ostaje poništen, a drugi zahtjev prihvaćanja ne šalje se.

Time se ispravlja [važan nalaz prvog neovisnog pregleda](https://github.com/ductura/Institution_front_web_chrome/pull/2199#issuecomment-7735516918): poslužitelj može prihvatiti prijedlog prije nego što klijentu dostavi odgovor. Granica je zakašnjeli, stvarno primljeni odgovor. Trajno izgubljeni odgovor ili ponovno učitavanje prije njegova primitka nisu riješeni ovim nastavkom: postojeći server ne daje izvorni odgovor na ponovljeni prihvat. Samo stanje `accepted` iz popisa nije dokaz točne primjene i ne koristi se za rekonstruiranje odgovora.

### Regresije zakašnjelog prihvata

Plan proizlazi iz stvarnog neovisnog nalaza; novi review i zasebni QA ocjenjuju novi head. Izvorni [QA BLOCK](https://github.com/ductura/Institution_front_web_chrome/pull/2199#issuecomment-7735545101) zbog nedostajućeg vizualnog dokaza ostaje sačuvan.

| Slučaj | Očekivanje i test |
| --- | --- |
| Odgovor stigne nakon isteka izolacije, bez drugog pisanja | Jedan HTTP zahtjev, nova izolacija, jedna stvarna v4 promjena i točna provjerena potvrda; `isolated-edit.test.ts`. |
| Pisanje, pa i pisanje uz Undo | Nema primjene stare odluke; `isolated-edit.test.ts`. |
| Jednaki bajtovi uz drugi broj revizije, hash segmenta ili lokalni slijed | Nema nastavka stare odluke; `isolated-edit.test.ts`. |
| Odjava ili zamijenjeni editor | Nema primjene u drugom kontekstu; `isolated-edit.test.ts`. |
| Izmijenjeni kasni odgovor ili pogrešna potvrda | Ne prikazuje se potvrđen uspjeh; `isolated-edit.test.ts`. |
| Transport ne vrati uspješan odgovor | Nema zaključivanja iz stanja prijedloga ni ponovnog POST-a; `isolated-edit.test.ts`. |
| Stvarna serverska transakcija već završila, odgovor još zadržan | `REPLAY-PRODUCERS` preko `route.fetch()` dovrši stvarni upis, pričeka oslobađanje editora postojećim rokom, isporuči isti odgovor i provjeri potpisanu promjenu, vraćanje i jednake točne oznake u obje uloge. |

Prije ispravka dva nova testa padaju na starom kodu. Nakon ispravka cijela datoteka izoliranog uređivanja prolazi 30 testova, uključujući 17 postojećih; dodatna tri postojeća skupa prijedloga prolaze 43 testa. Puni sistemski rezultat novog heada prati se zasebno u CI-ju. Raniji brojevi provjera u nastavku ovog dokumenta odnose se na njihove navedene povijesne revizije.

## Prihvaćeni prijedlozi

Prije zahtjeva prihvaćanja moraju biti potvrđeni i evidencijski zapis i potpuno isti dokument u prikazu uživo. Poslužitelj primjenjuje prijedlog na taj dokument. Klijent uspoređuje odgovor s planiranom zamjenom: identitet prijedloga, hash dokumenta prije izmjene, točne kanonske bajtove poslije, odlomak, raspon, uklonjeni i umetnuti tekst. Tek tada dopušta jednu transakciju.

Novi tekst nasljeđuje oblikovanje prvog zamijenjenog znaka, uključujući pripadajuće stilske atribute. Ne nasljeđuje oznaku da je izvorni tekst bio zalijepljen ili uvezen. Neizmijenjeni tekst, njegove oznake, izvori, inline elementi i naslovnica ostaju netaknuti.

Stvarni serverski test otkrio je da su dokument i segment različito verzionirani: dokument v4 s običnom promjenom legitimno šalje segment v2. Serverski priključak i SQL sada prihvaćaju postojeće podržane vrste segmenta uz odgovarajuću potvrdu te iste provjere vlasnika, revizije i točnih hashova prije i poslije. Rezervirani izvor `applied-suggestion` ostaje zabranjen. Segment pomiješan s vlastitim izmjenama ostaje obična valjana revizija i ne dobiva oznaku prijedloga.

Privatna poveznica prijedloga može nastati dok potvrda čeka potpis. Polja `revision` i `bound_at` ne znače javnu objavu. I čitač podrijetla i reprodukcija prikazuju oznaku tek nakon valjanog potpisa baš te revizije, s istim identitetom i kanonskim hashovima. Kasnija potpisana revizija s jednakim završnim hashom ne otključava nepotpisani cilj; odgođeni potpis izvornog cilja nakon napredovanja rada može objaviti njegovu izvornu oznaku.

## Vraćanje ranije verzije

Vraćanje v1, v3 i v4 dokumenata čuva identifikatore blokova, reference, izvore, fusnote, naslovnicu i ostale kanonske podatke. Početno učitavanje zadržava svoja pravila; uski način `{asEdit: true}` omogućuje vraćanje kao novu poništivu promjenu. Poništavanje i ponavljanje vraćaju iste identifikatore.

Novi ugovor API-ja 1.356.0 dopušta `{fromRevision, revision}`. Poslužitelj provjerava cijeli hash cilja i izvora pod istim vlasnikom i ustanovom. Oznaka se potvrđuje samo za reviziju iz provjerene potvrde. Ponavljanje istog zahtjeva ne može označiti drugu jednaku reviziju. Stari poziv samo s `fromRevision` ostaje kompatibilan.

Namjera označavanja putuje uz točan segment u postojećem lokalnom prostoru korisnika. Nema dodatnog sadržaja rada u toj namjeri. Potvrđena revizija dolazi isključivo iz postojeće provjere potvrde; naknadni zapis oznake može se ponoviti pri učitavanju ili povratku mreže. Zadržavanje i eksplicitno brisanje prate postojeća pravila odjave, oporavka i predaje.

Dexie nadogradnja v5 → v6 dodaje zasebnu tablicu namjera bez prepisivanja postojećih podataka. Potvrđena namjera ostaje dugovana i kada je tekst već spremljen; odjava i predaja uzimaju je u obzir. Pozadinski zahtjev za oznaku ima rok od 20 sekundi, a neuspjeli pokušaji koriste odmak od jedne do najviše 30 sekundi. Druga potvrda pristigla tijekom prvoga zahtjeva pokreće novi pregled reda, bez potrebe za otvorenim dijalogom povijesti. Brisanje namjere traži isti hash segmenta i potvrđenu reviziju.

Za potpuno jednak dokument prikazuje se „Tekst ove verzije već je u radu.” Ne izmišlja se nova promjena, revizija ili oznaka. Poslužiteljski `restoredFromRevision` prolazi i kroz povijest pa oznaka ostaje vidljiva nakon ponovnog otvaranja.

## Dokazi i objava

Cijeli klijentski paket prolazi 23.374/23.374 testova u 98 datoteka, uključujući zatvorene ugovore, negativne provjere i zabranu izravnih API poziva. Oba klijentska TypeScript projekta prolaze. Testni helper za prijedloge nalazi se u postojećoj testnoj mapi; produkcijski skener i njegov baseline nisu mijenjani.

Regresije koriste izmišljene dokumente i ključeve. Obuhvaćaju stvarni editor i potpisane potvrde, čekanje točnog segmenta uz kasnije pisanje, pogrešnu potvrdu, promjenu prijave, kanonsko vraćanje i poništavanje te potpuno jednaku verziju. Serverski testovi obuhvaćaju stvarni HTTP i PostgreSQL: nastavnikov obični prijedlog i prijedlog uz komentar, studentsko prihvaćanje, stvaran segment dopuštenog formata, miješanu reviziju bez oznake i točnu reviziju s istom oznakom za obje uloge.

Serverske migracije dodaju točno vezivanje vraćanja, podršku postojećim formatima segmenta pri vezivanju prijedloga i uvjet potpisa za javne oznake. Lokalni test baze nije primjena migracija na produkciju. Web koji šalje točan broj vraćanja treba poslužitelj API-ja 1.356.0 sa svim trima migracijama; stari poslužitelj zahtjev odbija, bez lažne potvrde oznake. Redoviti CI i provjera nakon spajanja ostaju obvezni.

Lokalne provjere obuhvaćaju 88 testova zajedničke izolacije, sesije i jezgre prijedloga te 172 aplikacijske regresije komentara, vraćanja, povijesti i spremnosti editora. Recorder prolazi 170 testova, uključujući granice pri smanjivanju velikog segmenta, pogrešku unutar niza događaja i kasnije pisanje tijekom izgradnje. Novi journal ima 30 ciljanih regresija trajne namjere, uz postojeće testove odjave, oporavka i nadogradnje. Brojevi različitih skupova mogu se preklapati; nisu zbroj jedinstvenih testova.

Završni serverski [neovisni review](https://github.com/ductura/Institution_server/pull/1677#issuecomment-7713521432) i [zasebni QA](https://github.com/ductura/Institution_server/pull/1677#issuecomment-7713524021) oba su izvršila svih 10.574 pgTAP tvrdnji u pet datoteka. QA je dodatno izvršio sedam stvarnih PostgreSQL integracijskih testova, 124 jedinična i 125 HTTP testova. Tri SQL dodatka prolaze repozitorijski Squawk, migration ledger ima 448 glavnih migracija, a ugovor 1.356.0 prolazi provjeru kompatibilnosti. Regresije odgođenog potpisa obuhvaćaju oba javna čitača i obje uloge. Verzije sheme dokumenta i dokaznog segmenta namjerno se ne izjednačavaju radi prolaska testa.

### Završna lokalna provjera nastavka

Priprema zapisivanja temelji se na spojenom [commitu reprodukcije `33841a2f`](https://github.com/ductura/Institution_front_web_chrome/commit/33841a2f2c05d604518ef9e3bd994d80f2964422). Završna produkcijska izgradnja nastavka ima build ID `PLgSwr3_909xTDhF0yd4O`. Puni `next build` završio je izlaznim kodom 0, uključujući TypeScript, prikupljanje podataka stranica i prerenderiranje. Korišteni su postojeći produkcijski postupak i `NODE_OPTIONS='--max-old-space-size=3584 --max-semi-space-size=4'`.

Nad tom izgradnjom 14. prosinca 2026. od 15:24 do 15:26 po Zagrebu ponovno su izvršene pregledničke regresije `replay-annotations.spec.ts`, `replay-roles.spec.ts` i `student-other.spec.ts`: **34/34**, bez preskočenih, neuspjelih ili nestabilnih testova, uz `retries: 0`. Izvođenje je trajalo približno 96 sekundi. Te provjere obuhvaćaju stvarnu produkcijsku aplikaciju u Chromiumu s kontroliranim API odgovorima; nisu zamjena za cijeli prijavljeni serverski stog. Hashovi pripremljenih produkcijskih izvora odgovaraju manifestu te izgradnje. Nakon nje mijenjani su samo dokumentacija i novi sistemski test.

Novi `e2e/sistem/reprodukcija-prijedlog-vracanje.sistem.ts` koristi postojeću prijavu kroz Preloader, zaseban sintetički zadatak, nastavnikov komentar s prijedlogom, studentsko prihvaćanje na kartici komentara i vraćanje kroz povijest. Provjerava točne potpisane segmente i kanonske dokumente, zasebno kasnije pisanje te identične oznake i odabrane prikaze reprodukcije za obje uloge. Završna neovisna provjera ispravila je obavezno protokolno zaglavlje live čitanja i usporedbu prikazanog teksta uz vidljivo prekrižene uklonjene dijelove.

Novi sistemski tok izvršen je u [uparenom runu 49374154438](https://github.com/ductura/Institution_front_web_chrome/actions/runs/49374154438): frontend `92633347…`, server `c1a57371…` i Preloader `0a8fd676…`. Prošla su sva 32 sistemska testa i 1.281 kanonski klijentski test, uz nepromijenjene pragove brzine. Taj rezultat potvrđuje tu točnu kombinaciju i dovršeno potpisivanje; nije zamjena za završni redovni CI pina `38a8af35…` ili regresije odgođenog potpisa.

Završna lokalna dopuna pina prolazi 3.690 ciljanih testova (1.281 kanonski serverski odgovor, 2.369 čitača ugovora, 24 vraćanja i 16 time-machine) te obje klijentske TypeScript konfiguracije. Generiranje iz pregledanog serverskog stabla, identičnog stvarnom mergeu, nije promijenilo nijedan od triju generiranih ugovora. Aktualni redovni CI i neovisni frontend review/QA prate se na [PR-u #2199](https://github.com/ductura/Institution_front_web_chrome/pull/2199). Nijedan ovdje navedeni test ne tvrdi da su migracije primijenjene u aktivnoj bazi ili da je novi staging objavljen.
