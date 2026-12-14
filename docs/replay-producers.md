# Zapisivanje vraćanja i prihvaćenih prijedloga

Vlasnik je 14. prosinca 2026. odobrio spajanje pripremljene reprodukcije i dovršavanje preostalog puta spremanja. Ovaj nastavak povezuje stvarne postupke u editoru s oznakama koje zajednički reproduktor već provjerava i prikazuje. Tri palete i kontrole reprodukcije ostaju zajedničke studentu i nastavniku.

## Jedna primjena, jedna potvrđena revizija

`LocalDocument` pruža `IsolatedEdit`. Postupak prvo zatvara i potvrđuje prethodno pisanje, a tijekom odluke blokira druge promjene dokumenta. Odabrana promjena prolazi kroz postojeći ProseMirror, recorder, lokalni journal, slanje i provjeru potpisane potvrde. Granice se uzimaju iz tog puta, ne iz popisa verzija ili posljednjeg prikaza statusa.

Ako server kasni, čekanje ostaje vezano uz hash i reviziju te konkretne promjene. Kasnije pisanje ne može potvrditi stariju operaciju. Promjena prijave, rada, vlasništva nad editorom ili zatvaranje predajom prekidaju primjenu. Dodatna promjena koju dodatak editora proizvede tijekom postupka mora se spremiti, ali ne smije dobiti neistinitu potvrdu da odgovara traženoj točnoj izmjeni.

Granica se zatvara sinkrono u recorderu, prije prvog asinkronog čitanja journala. Zato privremeni prekid lokalnog čitanja ili zapisivanja ne može spojiti posebnu promjenu s kasnijim tipkanjem. Postojeće ograničenje veličine i broja događaja, slijed, izvori i hashovi ostaju isti; obične promjene bez te granice nastavljaju se grupirati kao prije.

Čekanje odluke ograničeno je na 20 sekundi. Nakon isteka editor se oslobađa, a kontekst odluke odbija zakašnjeli pokušaj primjene. Privremeni pretpregled čuva slušač točne potvrde i ne predstavlja odjavu; nakon povratka u isti rad može se nastaviti pisati.

## Prihvaćeni prijedlozi

Prije zahtjeva prihvaćanja moraju biti potvrđeni i evidencijski zapis i potpuno isti dokument u prikazu uživo. Poslužitelj primjenjuje prijedlog na taj dokument. Klijent uspoređuje odgovor s planiranom zamjenom: identitet prijedloga, hash dokumenta prije izmjene, točne kanonske bajtove poslije, odlomak, raspon, uklonjeni i umetnuti tekst. Tek tada dopušta jednu transakciju.

Novi tekst nasljeđuje oblikovanje prvog zamijenjenog znaka, uključujući pripadajuće stilske atribute. Ne nasljeđuje oznaku da je izvorni tekst bio zalijepljen ili uvezen. Neizmijenjeni tekst, njegove oznake, izvori, inline elementi i naslovnica ostaju netaknuti.

Stvarni serverski test otkrio je da su dokument i segment različito verzionirani: dokument v4 s običnom promjenom legitimno šalje segment v2. Serverski priključak i SQL sada prihvaćaju postojeće podržane vrste segmenta uz odgovarajuću potvrdu te iste provjere vlasnika, revizije i točnih hashova prije i poslije. Rezervirani izvor `applied-suggestion` ostaje zabranjen. Segment pomiješan s vlastitim izmjenama ostaje obična valjana revizija i ne dobiva oznaku prijedloga.

## Vraćanje ranije verzije

Vraćanje v1, v3 i v4 dokumenata čuva identifikatore blokova, reference, izvore, fusnote, naslovnicu i ostale kanonske podatke. Početno učitavanje zadržava svoja pravila; uski način `{asEdit: true}` omogućuje vraćanje kao novu poništivu promjenu. Poništavanje i ponavljanje vraćaju iste identifikatore.

Novi ugovor API-ja 1.356.0 dopušta `{fromRevision, revision}`. Poslužitelj provjerava cijeli hash cilja i izvora pod istim vlasnikom i ustanovom. Oznaka se potvrđuje samo za reviziju iz provjerene potvrde. Ponavljanje istog zahtjeva ne može označiti drugu jednaku reviziju. Stari poziv samo s `fromRevision` ostaje kompatibilan.

Namjera označavanja putuje uz točan segment u postojećem lokalnom prostoru korisnika. Nema dodatnog sadržaja rada u toj namjeri. Potvrđena revizija dolazi isključivo iz postojeće provjere potvrde; naknadni zapis oznake može se ponoviti pri učitavanju ili povratku mreže. Zadržavanje i eksplicitno brisanje prate postojeća pravila odjave, oporavka i predaje.

Dexie nadogradnja v5 → v6 dodaje zasebnu tablicu namjera bez prepisivanja postojećih podataka. Potvrđena namjera ostaje dugovana i kada je tekst već spremljen; odjava i predaja uzimaju je u obzir. Pozadinski zahtjev za oznaku ima rok od 20 sekundi, a neuspjeli pokušaji koriste odmak od jedne do najviše 30 sekundi. Druga potvrda pristigla tijekom prvoga zahtjeva pokreće novi pregled reda, bez potrebe za otvorenim dijalogom povijesti. Brisanje namjere traži isti hash segmenta i potvrđenu reviziju.

Za potpuno jednak dokument prikazuje se „Tekst ove verzije već je u radu.” Ne izmišlja se nova promjena, revizija ili oznaka. Poslužiteljski `restoredFromRevision` prolazi i kroz povijest pa oznaka ostaje vidljiva nakon ponovnog otvaranja.

## Dokazi i objava

Cijeli klijentski paket prolazi 23.374/23.374 testova u 98 datoteka, uključujući zatvorene ugovore, negativne provjere i zabranu izravnih API poziva. Oba klijentska TypeScript projekta prolaze. Testni helper za prijedloge nalazi se u postojećoj testnoj mapi; produkcijski skener i njegov baseline nisu mijenjani.

Regresije koriste izmišljene dokumente i ključeve. Obuhvaćaju stvarni editor i potpisane potvrde, čekanje točnog segmenta uz kasnije pisanje, pogrešnu potvrdu, promjenu prijave, kanonsko vraćanje i poništavanje te potpuno jednaku verziju. Serverski testovi obuhvaćaju stvarni HTTP i PostgreSQL: nastavnikov obični prijedlog i prijedlog uz komentar, studentsko prihvaćanje, stvaran segment dopuštenog formata, miješanu reviziju bez oznake i točnu reviziju s istom oznakom za obje uloge.

Serverske migracije dodaju točno vezivanje vraćanja i podršku postojećim formatima segmenta pri vezivanju prijedloga. Lokalni test baze nije primjena migracija na produkciju. Web koji šalje točan broj vraćanja treba poslužitelj API-ja 1.356.0 s tim migracijama; stari poslužitelj zahtjev odbija, bez lažne potvrde oznake. Redoviti CI i provjera nakon spajanja ostaju obvezni.

Lokalne provjere obuhvaćaju 88 testova zajedničke izolacije, sesije i jezgre prijedloga te 172 aplikacijske regresije komentara, vraćanja, povijesti i spremnosti editora. Recorder prolazi 170 testova, uključujući granice pri smanjivanju velikog segmenta, pogrešku unutar niza događaja i kasnije pisanje tijekom izgradnje. Novi journal ima 30 ciljanih regresija trajne namjere, uz postojeće testove odjave, oporavka i nadogradnje. Brojevi različitih skupova mogu se preklapati; nisu zbroj jedinstvenih testova.

Serverske provjere uključuju pet testova na stvarnom PostgreSQL-u i 10.469 pgTAP tvrdnji za vraćanje, ovlasti, vezivanje prijedloga i reprodukciju, uz HTTP, domenske i ugovorne regresije. Oba SQL dodatka prolaze repozitorijski Squawk, migration ledger ostaje usklađen, a ugovor 1.356.0 prolazi provjeru kompatibilnosti prema prethodnom mainu. Verzije sheme dokumenta i dokaznog segmenta namjerno se ne izjednačavaju radi prolaska testa.

### Završna lokalna provjera nastavka

Priprema zapisivanja temelji se na spojenom [commitu reprodukcije `33841a2f`](https://github.com/ductura/Institution_front_web_chrome/commit/33841a2f2c05d604518ef9e3bd994d80f2964422). Završna produkcijska izgradnja nastavka ima build ID `PLgSwr3_909xTDhF0yd4O`. Puni `next build` završio je izlaznim kodom 0, uključujući TypeScript, prikupljanje podataka stranica i prerenderiranje. Korišteni su postojeći produkcijski postupak i `NODE_OPTIONS='--max-old-space-size=3584 --max-semi-space-size=4'`.

Nad tom izgradnjom 14. prosinca 2026. od 15:24 do 15:26 po Zagrebu ponovno su izvršene pregledničke regresije `replay-annotations.spec.ts`, `replay-roles.spec.ts` i `student-other.spec.ts`: **34/34**, bez preskočenih, neuspjelih ili nestabilnih testova, uz `retries: 0`. Izvođenje je trajalo približno 96 sekundi. Te provjere obuhvaćaju stvarnu produkcijsku aplikaciju u Chromiumu s kontroliranim API odgovorima; nisu zamjena za cijeli prijavljeni serverski stog. Hashovi pripremljenih produkcijskih izvora odgovaraju manifestu te izgradnje. Nakon nje mijenjani su samo dokumentacija i novi sistemski test.

Novi `e2e/sistem/reprodukcija-prijedlog-vracanje.sistem.ts` koristi postojeću prijavu kroz Preloader, zaseban sintetički zadatak, nastavnikov komentar s prijedlogom, studentsko prihvaćanje na kartici komentara i vraćanje kroz povijest. Provjerava točne potpisane segmente i kanonske dokumente, zasebno kasnije pisanje te identične oznake i odabrane prikaze reprodukcije za obje uloge. Završna neovisna provjera ispravila je obavezno protokolno zaglavlje live čitanja i usporedbu prikazanog teksta uz vidljivo prekrižene uklonjene dijelove.

Taj novi sistemski tok prolazi strogu ciljanu TypeScript provjeru i Playwright ga prikuplja kao jedan test, ali **još nije izvršen na cijelom stogu**. Njegov stvarni prolaz čeka standardni sistemski CI s pinom na spojeni serverski commit. Pin se ne mijenja prema neobjavljenoj grani. Lokalni commit pripreme nije tvrdnja o prolazu te provjere ni o produkcijskoj primjeni migracija.
