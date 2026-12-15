# Nastavnički pregled i Ductura Studio 60

## Kad student započne rad

1. **Student** otvara zadatak i odabire **Započni rad**. U uređivaču dodaje poglavlje kroz **Umetni**, gumb ispod teksta ili pretraživanje alata tipkama Ctrl+K. Na mobitelu se pri pisanju pojavljuju kontrole za uređivanje. **Spusti tipkovnicu** vraća navigaciju.
2. **Nastavnik** otvara rad i odabire **Studio**. Nakon što aplikacija potvrdi da je nacrt prazan, svih 60 brojeva vodi na 49 alata. Pojmovnik i privatna priprema dostupni su odmah. Za komentar ili fokus na rečenicu potreban je odlomak.
3. Kad stigne prvi odlomak, otvoreni fokus na rečenicu, slijepi pregled i označavanje hipoteze mogu ga prikazati odmah. Ako već pišeš u Putovnici ili uređuješ izračun, odlomak se pojavljuje među opcijama. Sam biraš želiš li ga povezati s unosom. U već popunjenom pregledu kopija se i dalje osvježava pri ponovnom otvaranju Studija.
4. Dugi pritisak na riječ ili broj u nastavničkom pregledu otvara kružni izbornik kad je uključen. Odabir teksta i pomicanje stranice imaju prednost. Na tipkovnici je dostupan Alt+Enter uz kursor u riječi.
5. U alatima **Povezane vrijednosti** i **Podaci i dokazi** odaberi **Uvezi tablicu**. Ako uvoz započneš prije prvog odlomka, popis odlomaka s brojevima pojavit će se čim stigne odgovarajući tekst. Uvezeni sadržaj ostaje u nastavnikovim privatnim bilješkama.
6. Na karti otvori hipotezu i odaberi **Usporedi s nalazom**. Pri povratku ostaje sačuvan nacrt pitanja. Za slanje studentu pripremi zaseban komentar i pregledaj ga prije slanja.

Ogledni rad ima odvojeno lokalno spremanje. Nacrt u kolegiju koristi vlastiti dokument, izvore, pravila i zapise pisanja. Student može pregledati podrijetlo teksta prije predaje. Ako učitavanje popisa verzija ne uspije, u povijesti rada ostaje poveznica za reprodukciju.

## Rad nastavnika na novom tekstu

Ako na **Ploči za konzultacije** pišeš karticu dok stiže prvi odlomak, Studio zadržava nacrt i položaj kursora. Odlomak se pojavljuje među ponuđenim poveznicama. Kartica ostaje nepovezana dok ga sam ne odabereš. U izborniku **Nastavnik** odmah su dostupni komentar i vježba na kopiji.

U alatu **9** Studio iz rada u formatu V4 preuzima opise slika i tablica te izdvojene jednadžbe. Odabirom stavke vraćaš se na njezino mjesto u radu. Uređeni opis ostaje u tvojem popisu. U alatu **Mjerila i primjeri** pregledavanje primjera ostavlja zbirku nepromijenjenom. U privatne bilješke spremaju se skupovi koje izradiš ili urediš.

Ako se Studio ne učita, odaberi **Pokušaj ponovno**. Rad ostaje otvoren.

## Vježba na kopiji otvorene predaje

Za studentski prikaz slajdova odaberi **Uredi kao student → Isprobaj kao student na kopiji ovog rada**. Otvara se isti alat s tekstom otvorenog rada. Križićem se vraćaš na nastavnički prikaz. Za vježbu s izmišljenim sadržajem i dalje možeš odabrati ogledni rad.

U Studiju otvori **Nastavnik → Vježba na kopiji predaje → Pokreni vježbu**. Vježba se otvara u istom alatu s tekstom rada i odabranim odlomkom. Dostupna je kad rad ima tekst. Na uvezenoj kopiji vrati se u pregled izvornog rada. Zatvori vježbu križićem za povratak u otvoreni pregled. Privatni nacrt ostaje u pregledu.

Ovo je privremena simulacija obiju uloga. Javni zapis, odgovor studenta i ostale potvrde vrijede samo unutar vježbe. Okvir dobiva snimku teksta s poglavljima, izvorima i podacima o inačicama. Privatne bilješke, komentari i razgovori ostaju izvan vježbe. Nema veze za spremanje ili slanje. Izvoz ne stvara datoteku na uređaju, a prijenos teksta učitava pripremljeni paket unutar iste vježbe. Ponovnim otvaranjem počinješ ispočetka.

### Provjera kopije s istim sadržajem

```sh
for width in 400 1440; do
  COMPARE_SIGNED=rehearsal VIEW_WIDTH="$width" REPORT_DIR="viz-out/rehearsal-$width" \
    node scripts/teacher-signed-actions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
done
```

Test otvara vježbu iz nastavničkog pregleda s izmišljenom predajom V3 i simuliranim odgovorima poslužitelja. Izvorni prikaz iz ZIP-a dobiva isti tekst, poglavlja, izvore, povijest i početni odabir. Vrijeme i oznake su ponovljivi. Nakon prolaznih poruka uspoređuju se cijele snimke PNG, tekst i vrijednosti polja. Na 400 × 900 i 1440 × 900 px u Chromiumu podudaraju se svih 205 parova ulaza i koraka po širini (60 ulaza i 145 koraka). Test provjerava i da se revizija privatnih bilježaka nije promijenila. Provjera spremanja i stvarne razmjene zasebna je od vizualne provjere vježbe.

## Vježba na oglednom radu

U bočnom izborniku nastavničkog pregleda odaberi **Vježba na oglednom radu**. Na mobitelu najprije otvori **Sadržaj i alati**. Nova kartica prikazuje svih 60 radnji izvornog Studija na oglednom radu. Gumbom **Nastavnik** možeš prijeći u ulogu studenta.

Za vježbu u alatu koji već koristiš odaberi **Nastavnik → Ogledni rad s obje uloge → Isprobaj isti alat kao nastavnik**. Poveznica prenosi samo naziv alata. U vježbi koristi izmišljene podatke jer se promjene mogu zadržati u pregledniku. Zatvori karticu vježbe i odaberi **Natrag u Studio** za nastavak rada s neposlanim nacrtom.

### Provjera vježbe otvorene iz nastavničkog pregleda

Pokreni lokalnu aplikaciju i iz korijena repozitorija izvrši sljedeće naredbe uz putanju do neizmijenjenog nastavničkog prototipa.

```sh
for width in 400 1440; do
  COMPARE_SIGNED=practice VIEW_WIDTH="$width" REPORT_DIR="viz-out/practice-$width" \
    node scripts/teacher-signed-actions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
done
```

U Chromiumu je 14. prosinca 2026. provjeren ulazak kroz **Nastavnik → Ogledni rad s obje uloge → Otvori svih 60 radnji** i povratak na pregled. Na svakoj su se širini podudarali svih 60 otvaranja i 145 snimki nakon daljnjih koraka. Ukupno je jednako 410 od 410 parova. Među njima su sva 23 mobilna i 32 računalna koraka iz ranije skupine od 55 razlika, izvedena na oglednim podacima.

Datoteka `practice.json` sadrži broj radnje, korak, SHA-256 obiju snimki i ishod usporedbe teksta i vrijednosti polja. Korak 0 označava otvaranje. Snima se cijeli prozor visine 900 px nakon nestanka prolazne obavijesti. Za radnju 58 student priprema slajd pa nastavnik otvara prikaz. Četrnaest koraka specifičnih za stvarni pregled po širini ostaje u zasebnoj provjeri predaje. Rezultati se djelomično preklapaju s drugim provjerama oglednog rada i ne zbrajaju se s njima.

### Predaja s povezanom tablicom

U provjeri prijavljenog nastavnika s testnom predajom V3, istim tekstom i istom tablicom (`COMPARE_SIGNED=steps`, `STUDENT_DIST=../Ductura_Studio_60/Student/dist`) nakon nestanka prolaznih poruka piksel po piksel podudara se 120 od 141 para na mobitelu (400 × 900) i 110 od 141 na računalu (1440 × 900). Od 282 para razlikuje se 52. Još 18 koraka po širini nema usporedivu nastavničku radnju u prototipu. To je zasebna provjera od vježbe na oglednom radu.

Na 52 različite snimke provjereno je 455 pojavljivanja zajedničkih kontrola u sadržaju alata (173 na mobitelu i 282 na računalu). Sve imaju jednak položaj i veličinu. Broje se gumbi, polja, padajući popisi, poveznice i zaglavlja sklopivih izbornika s istim ključem i rednim brojem. Zasebne radnje aplikacije nisu dio tog broja. Na ove dvije širine provjera s istim prilogom prijavljuje pomak zajedničkih kontrola ili različitu snimku radnog stola kao pogrešku.

U prethodnom mjerenju s istim prilogom razlikovao se 61 par. Na prvom otvaranju radnog stola tablica iz rada ima prednost, a ako je nema, otvara se prva tablica povezana s odlomkom. Uvoz bez poveznice ne dodaje se automatski. Spremljeni raspored i ručno uklanjanje ostaju sačuvani. Razlike i dalje uključuju privatnost bilježaka, stanje predaje, oznaku slijepog pregleda i izbornike uz pojedine zapise.

### Izvorna snimka i dodatne radnje nastavnika

U prijavljenom pregledu nastavnik može pokrenuti reprodukciju i iz zaglavlja. Tipka ostaje visoka najmanje 44 px i ne pomiče sadržaj. Slijepi i vršnjački pregled, prenesena kopija i projekcija zadržavaju zaglavlje bez te tipke.

U načinu `SIGNED_REFERENCE=1` usporedba najprije sprema izvorne snimke. U `steps.json` polje `status` opisuje izvorni ZIP nakon prolaznih poruka. Za prikaze s dodatnom radnjom provjera zatim crta zasebnu tipku u referentnom prikazu. Polja `withReplay` i `replayStatus` bilježe sažetak i rezultat te dodatne snimke. Usporedba provjerava visinu zaglavlja prije i nakon umetanja. Kod aplikacije ostaje netaknut.

Završni rezultat u `submitted.json` uključuje i dogovorene razlike u tekstu i radnjama zaključane predaje. Za izvještaj o doslovnoj podudarnosti sa ZIP-om broji samo `status === "equal"` iz `steps.json`. Radnje koje postoje samo u aplikaciji ili zahtijevaju drugi redoslijed koraka provjeravaju se zasebno.

Rezultat lokalne provjere od 15. prosinca 2026. s izmišljenom predajom V3 i simuliranim API-jem

| Prozor | Izvorni ZIP | S gumbom za reprodukciju | S gumbom i prilagodbama predaje | Vježba prema ZIP-u |
| --- | ---: | ---: | ---: | ---: |
| 400 × 900 | 6/141 | 120/141 | 141/141 | 205/205 |
| 1440 × 900 | 5/141 | 110/141 | 141/141 | 205/205 |

Na obje širine izvršeno je po 159 koraka kroz 60 stavki. Od toga je 141 korak po širini imao usporediv par snimki. Preostalih 18 obuhvaća uvoz i provjeru podataka, privatne hipoteze, uređivanje slajdova, portfelj i zasebne radnje nastavnika. Njihovo izvršavanje provjerava funkcionalni prolaz. Na 52 para nakon dodavanja gumba, 455 pojavljivanja zajedničkih kontrola imalo je iste dimenzije i položaj. Provjera ne potvrđuje isporuku poruka stvarnom primatelju ni spremanje u udaljenu bazu.

### Dvije reference za istu predaju

Prva usporedba zadržava izvorni ZIP. Druga provjerava kako bi izgledao s porukama i radnjama za zaključanu predaju. To je prilagodba prototipa izrađena za ovu provjeru. Kod aplikacije i izvorni ZIP ostaju nepromijenjeni.

Pokreni lokalnu aplikaciju i upotrijebi isti Chromium za oba prolaza. U primjeru se obje distribucije nalaze u susjednom direktoriju.

```sh
set -e
for width in 400 1440; do
  export VIEW_WIDTH="$width" REPORT_DIR="viz-out/submitted-$width"
  SIGNED_REFERENCE=1 COMPARE_SIGNED=steps STUDENT_DIST=../Ductura_Studio_60/Student/dist \
    node scripts/teacher-signed-actions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
  COMPARE_SIGNED=reference \
    node scripts/teacher-signed-actions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
done
```

Prvi prolaz sprema izvorne snimke i rezultate u `steps.json`. Za različite parove dodatno pomiče pokazivač izvan kontrola na obje stranice i sprema stanje prikaza ZIP-a, uključujući položaj klizača i vrijednosti polja. Koristi samo sintetičke podatke.

Drugi prolaz provjerava SHA-256 snimki. Već jednaki parovi ostaju u izvornom obliku. Za svaki različiti par mora najprije reproducirati istu snimku ZIP-a s pomaknutim pokazivačem. U toj kopiji zamjenjuje poruke o vježbi, privatnosti i stanju predaje, dodaje izbornike uz zapise te koristi šifru istog rada za slijepi pregled. Snimka aplikacije uspoređuje se cijela, bez maskiranja i tolerancije. Nova razlika izvan pregledanih koraka, neuspjela reprodukcija ili odstupanje od prilagođene reference prekida provjeru s pogreškom. Rezultat je u `submitted.json`.

Rezultati od 14. prosinca 2026. za testnu predaju V3 nakon nestanka prolaznih poruka

| Prozor | Izvorni ZIP | Ponovljene snimke ZIP-a prije prilagodbe | Prilagođene snimke | Ukupno s prilagodbama |
| --- | ---: | ---: | ---: | ---: |
| 400 × 900 | 120/141 | 21/21 | 21/21 | 141/141 |
| 1440 × 900 | 110/141 | 31/31 | 31/31 | 141/141 |

Rezultati vrijede za ove korake, testne podatke i Chromium. Svaki od 18 koraka po širini bez odgovarajuće radnje u ZIP-u ostaje izvan oba zbroja. Nakon ponovnog učitavanja na obje su širine provjereni privatna hipoteza, nacrt slijepog pregleda i slajd.

## Što je dostupno

U nastavničkom pregledu odaberi **Studio**. Gumb **Nastavnik** u zaglavlju otvara izbornik s alatima aplikacije, statusom spremanja, komentarom i oglednim radom. Upozorenja o nespremljenim bilješkama prikazuju se i kad je izbornik zatvoren. Otvoreni alat određuje koja je dodatna radnja dostupna u tom izborniku. Glasovna bilješka nudi **Podijeljene snimke**, Dva mentora **Dogovor s drugim nastavnikom**, Vršnjački pregled **Upravljaj recenzijama zadatka**, Portfelj napretka **Otvori podijeljene osvrte**, a Živi izračuni i Podrijetlo grafikona **Podaci i dokazi**. Izbornik također nudi dodavanje odlomka na kartu, označavanje odlomka ili hipoteze, uvoz prve tablice te objašnjenje privatnosti samoprocjene, ovisno o otvorenom alatu. Početna stranica nudi **Novo 31–60**, **Prvih 30** i **Sve**. Pretraživanje prihvaća naziv ili broj radnje. Isti prikaz može pokrivati više od jedne radnje.

U izborniku **Nastavnik** nakon procjene nalazi se **Otvori novi krug**. U alatima za mentorstvo ondje su dostupni prijenos prijedloga i radnje za tumačenje odlomka. Uz polja su kratke upute o privatnosti i zaključanoj predaji. Uz uvoz tablice odaberi **Više** za pojedinosti o pohrani.

| Gdje | Što se može raditi | Pohrana |
| --- | --- | --- |
| Pregled predaje, izbornik **Alati aplikacije** | Dosadašnjih 17 odredišta za predani rad, od toga 15 i prije predaje. I dalje su dostupni komentari, zahtjev za doradu, usporedba, reprodukcija, konzultacije i ocjene. | Postojeći poslužiteljski postupci i ovlasti |
| Studio iznad otvorenog rada | 49 alata za rad s kopijom pročitanih odlomaka, povratak na odlomak, odabrani navod i povijest predanih verzija kad postoje. Nastavnik ne uređuje predaju. | Privatno za nastavnika po radu i verziji, uz [poslužitelj 1.355.0](https://github.com/ductura/Institution_server/pull/1675). Nakon prekida veze **Ponovi spremanje** najprije provjerava postojeće bilješke. Pri sukobu nacrt ostaje u kartici. Zatvaranje kartice tada može izgubiti nespremljeni tekst. |
| **Ogledni rad s obje uloge** → **Otvori mentorski pregled** | Izmišljeni diplomski rad, tri verzije, komentari i promjena uloge. Obrana može koristiti dvije kartice istog preglednika. | Lokalno u pregledniku. Učitani PDF može ostati u pregledniku do uklanjanja. |
| **Otvori nacrt za pisanje** | Odvojena kopija za uređivanje, preslagivanje poglavlja, izmjene teksta, police, tablice i povrat izmjena. U oglednom Studiju može se otvoriti i iz studentskog prikaza. | Lokalne kopije po verziji, odvojene od zaključanih predaja |

Za provjeru samog primjera u pokrenutoj aplikaciji otvori `/aplikacija/studio60/index.html`, `/aplikacija/studio60/index.html?studio=home` ili `/aplikacija/studio60/draft.html`. U ogledni dio nemoj unositi podatke stvarnih studenata. Simulacija dviju uloga nema učinka na prijavu ni na studentski editor aplikacije. Radnje „predaj” ili „podijeli” unutar izdvojene radionice ne objavljuju podatke drugoj osobi. Za stvarno slanje i dalje služe alati aplikacije.

## Suradnja na stvarnom radu

- Kad student potvrdi obavijest za zadatak, prijavljeni uređivač može slati prikaz teksta nastavniku koji ima pristup tom radu. Predaja i odjava zaustavljaju slanje. Otvaranje iz lokalne kopije bez potvrde poslužitelja ne uključuje slanje.
- **Komentar studentu** priprema komentar uz provjereni odlomak. U alatu **41 Smjerovi dorade** oba prijedloga mogu se prenijeti u obrazac. Nastavnik pregledava poruku i sam bira **Dodaj komentar**. Postojeći nacrt ima prednost.
- U otvorenom radu paneli komentara i dorada traže novosti svakih pet sekundi dok je kartica vidljiva. U slučaju nedostupnosti poslužitelja razmak raste do minute. Studentovo pisanje obrazloženja privremeno zaustavlja osvježavanje dorada. Zvono obavijesti zadržava vlastiti interval.
- Studio sprema do 256 KiB privatnog stanja po nastavniku i radu, s odvojenim unosima za nacrt i predaje. Zastarjela izmjena iz druge kartice ne prepisuje spremljene podatke. Izvorni PDF i nepodijeljena snimka ostaju u otvorenoj kartici. Podijeljena snimka sprema se odvojeno od privatnih bilješki. Kopije uvezene radi čitanja ne uključuju se u spremanje.
- Ugovor za profile, privatne bilješke, vrstu komentara, vršnjačke recenzije i razmjenu uz rad generira se naredbom `node scripts/studio-contracts.mjs ../Institution_server` nakon generiranja API-ja u poslužiteljskom projektu. Ukloniti privremeni izvadak kad objavljeni paket uključi ove rute i polja.

## Unutarnji prikazi i radnje

| Ulaz na prijavljenom radu | Što se otvara | Učinak potvrde |
| --- | --- | --- |
| Broj verzije iznad lista | Popis predaja, tekst ranije predaje ili izbor starije i novije verzije | Usporedba čita razlike s poslužitelja. Pregled ranije predaje prikazuje tekst iz tih razlika. Trenutačna predaja i komentari ostaju nepromijenjeni. |
| **+ Komentar** ili **Novi komentar** na mobitelu | Obrazac za cijeli rad, odabir odlomka, banka komentara i izbor **Uvrsti u plan dorade** | **Sačuvaj skicu** zadržava neposlani tekst u ovom pregledu. Tek **Dodaj komentar** šalje poruku. Odabir za plan prati ID potvrđene rasprave u otvorenom pregledu. |
| **Plan dorade** | Poruka, uređivanje i preslagivanje uputa, rok, pregled za studenta | **Pripremi zahtjev** prenosi nacrt u postojeći obrazac za doradu. Za slanje treba potvrditi zahtjev. Plan ostaje u pregledu do izlaska ili promjene predaje. |
| **Ctrl+K** i **Prikaz rada** | Pretraživanje uz istaknute pogotke i nazive poglavlja, odvojene boje lista i okvira, veličina teksta i čitanje | Odabir rezultata vraća se na odlomak. Postavke ne mijenjaju tekst rada. |
| **Studio** | Povratak iz izbora oglednog rada u otvoreni alat, privatni krugovi procjene i zbirke mjerila | Osvrt, dogovor mentora, smjerovi dorade i pitanje za obranu mogu pripremiti komentar koji nastavnik pregleda i šalje pod svojim imenom. |
| **Pisanje i fokus** | Označavanje izabrane rečenice, prethodna i sljedeća rečenica, izlaz tipkom Escape. U izborniku **Nastavnik → Reprodukcija odlomka** možeš pogledati nastanak odabranog odlomka ili cijelog rada. Povratak čuva neposlani podsjetnik. | U oglednom radu ispravljena je pogreška ZIP-a koja je nakon otvaranja fokusa bez kursora vraćala odabir na prvu rečenicu. |

### Razlike pri radu s prijavljenim računom

- Studio uzima odlomke i izvore iz istog provjerenog dokumenta. Bilješke uz otvoreni nacrt ne pripadaju prethodnoj potvrdi. Za predaju se koristi broj prikazane verzije. Kartice starijih predaja broje riječi u odlomcima iz dostupne usporedbe, bez naslova. Kad tekst nije dostupan, ostaju datum i vrijeme.
- Vrsta komentara sprema se uz izravnu objavu, prijedlog izmjene i unos u banku. Plan prikazuje vrstu kad je poslužitelj vrati. Knjižna oznaka na kartici komentara mijenja izbor za plan. Završenu vježbu obrane treba ručno uključiti ako je potrebna u planu.
- Potvrda plana u oglednom radu mijenja samo lokalni prikaz. Na prijavljenom radu nastavnik pregledava upute i rok u postojećem obrascu prije slanja. Gumbi **Isprobaj kao student** i **Isprobaj kao recenzent** nude otvaranje istog alata u novoj kartici s oglednim radom. To ne prenosi tekst predaje, privatne bilješke ili ovlasti.

U samostalnom primjeru **Izvor uz tekst** sprema priloženi PDF u lokalnu pohranu preglednika kada je dostupna. Izvornik se otvara u novoj kartici u čitaču aplikacije na označenoj stranici. Moguće ga je preuzeti ili ukloniti. PDF prijavljenog rada ostaje u memoriji kartice. Koristi samo izmišljene podatke u primjeru.

### Što vidi druga osoba

Poruke poslane kroz obrazac komentara pripadaju raspravi uz rad. Snimke, osvrti iz portfelja i dogovori mentora imaju zasebne popise i ovlasti. Mogu ih pročitati sudionici s pristupom komentarima. Prikaz u Studiju povezuje samo prepoznate poruke nastavnika i odgovore studenta. Uređivanje naslova ili broja kruga u obrascu može prekinuti automatsko povezivanje. Komentari nisu zapečaćeni odgovori. Prije razmjene na zaključanom radu potrebno je omogućiti doradu.

| Broj | Postupak |
| --- | --- |
| 1, 3, 28, 33, 34, 43 | Privatna analiza teksta, podataka i literature. Citat vodi samo do potvrđenog odlomka. Izvorni tekst i datoteke studenta ostaju nepromijenjeni. |
| 2 | **Otvori izvornik** otvara čitač unutar Studija. **Natrag na veze** ili Escape vraća na prethodno mjesto. Uvoz i izbornik **Nastavnik** objašnjavaju da je PDF privremen. Nakon ponovnog učitavanja stranice **Ponovno poveži PDF** povezuje oznake s lokalnom datotekom. Za novije priloge s kontrolnim sažetkom provjerava se sadržaj, a za stare samo naziv i broj stranica uz nastavnikovu potvrdu da je riječ o istom prilogu. |
| 3, 28, 34, 48 | Nepotvrđeni uvoz ostaje u sučelju do potvrde ili odustajanja. Nova analitička kopija ne nasljeđuje odlomak prethodne tablice. Odabir vrijednosti u grafikonu otvara izvornu ćeliju. Uređivanje privatnog podatka vodi u alat 3, a uklanjanje tablice traži potvrdu u alatu 28. Tabulator na kraju retka čuva prazno zadnje polje. |
| 14, 15 | Nastavnik priprema pitanje i zadatak za drugi odlomak. Tragovi ostaju privatni dok pojedini trag ne potvrdi za slanje. Student može zatražiti trag ili uz objašnjenje priložiti označeni navod iz drugog odlomka. Prije potvrde primjene ponovno se provjeravaju izvorni odlomak i mjesto navoda. |
| 16 | Pripremljena snimka i nedovršeni prijepis ostaju uz odabrani odlomak kad promijeniš alat. Zatvaranjem pregleda gubiš nepotvrđeni sadržaj. U izborniku **Dijeljenje** uz snimku nastavnik može prenijeti prijepis u nacrt komentara ili posebno potvrditi dijeljenje snimke sa studentom. Prijepis se uključuje samo ako je označen. Najviše pet snimki po radu, do 310 000 bajtova svaka. Studentov prikaz provjerava pristup prije reprodukcije, pri povratku i svakih pet sekundi dok je otvoren. Opoziv zaustavlja reprodukciju pri sljedećoj provjeri. Ne može poništiti već preslušano. |
| 19, 23 | Nastavnik bira primjer ili poziva na samoprocjenu. Student u komentarima bira razinu i upisuje obrazloženje. Studio prikazuje usporedbu nakon nastavnikove procjene. Dijeljenje nastavnikove razine traži potvrdu i izostavlja privatno obrazloženje. Nakon privatne procjene gumb **Isprobaj kao student** otvara zaseban primjer. Novi krug pokreće se uz zaključani kriterij. |
| 20 | Nastavnik odabire što treba pripremiti za pregled. Student može odgovoriti osvrtom. Nastavnik u razgovoru potvrđuje spremnost ili traži dodatnu vježbu. |
| 21, 22 | Pitanje za probu obrane i promijenjena pretpostavka imaju zasebne pozive i odgovore. Student može pokrenuti, zaustaviti i vratiti brojač od 90 sekundi. Istek vremena ne šalje odgovor. |
| 24 | Nastavnik može usporediti hipotezu s nalazom, otvoriti odlomak, prikazati hipotezu na karti i pripremiti pitanje za obranu. Povratak s karte zadržava nacrt i odabrani nalaz. |
| 58 | **Uredi kao student** vodi u odvojeni ogledni rad. Za privatno izlaganje upotrijebi **Nastavnik → Sastavi slajd**, a zatim **Dodaj slajd** u samom alatu. Pitanje o slajdu vodi na izvorni tekst. Kad završiš izlaganje, vraćaš se na odabrani slajd bez privatnih bilješki i uređivanja. Za nastavak pripreme odaberi **Nastavnik → Uređivanje i bilješke**. Za povratak na pregled odaberi **Nastavnik → Pregled bez bilješki**. |
| 60 | Pri promjeni filtra putovnica zadržava nepotvrđeni tekst, etapu i odlomak samo u otvorenom pregledu. Nepotvrđeni tekst ne ulazi u izvoz. Komentar se priprema u izborniku **…** uz odgovarajući zapis ili nacrt. |
| 25 | U privatnoj vježbi jedan nastavnik može isprobati obje uloge. Nepotvrđeni prijedlozi ostaju u otvorenom pregledu, odvojeno po ulozi i razgovoru. Za stvarni dogovor bira drugog nastavnika s pristupom radu. Nakon dvije preporuke druga strana vraća prijedlog ili potvrđuje dogovor. Nastavnik zasebno šalje samo završnu uputu putem komentara. Oba mentora i nakon ponovnog otvaranja vide vraćene prijedloge, autora svakog prijedloga i napomene za doradu. Razgovor podržava do 50 vraćanja. Starija sučelja poslužitelja ne mogu obnoviti ranije odbačene prijedloge. |
| 26 | Svaki par čuva zaseban neposlani nacrt upute u otvorenom pregledu. U izborniku **Nastavnik** odaberi **Upravljaj recenzijama zadatka**. Za novi krug nastavnik može uključiti prethodno odobravanje osvrta. Vraćanje s razlogom omogućuje novu predaju do roka. Autor vidi samo odobreni osvrt bez identiteta recenzenta te može odgovoriti jednom. Povlačenje odobrenog osvrta zasebna je radnja. Izbor se ne mijenja u postojećem krugu. |
| 30 | Student odabire rad ili upisuje drugi naslov, razdoblje, vještinu i osvrt. Privatni osvrt sprema se uz rad i čita ga samo student koji je vlasnik rada. Nije dio razgovora ni nastavničkih bilješki. Naslov drugog rada ulazi u tekst i ne daje pristup tom radu. Dijeljenje s nastavnicima ovog zadatka traži potvrdu. Opoziv vraća osvrt u privatnu zbirku i uklanja komentar mentora. Svaka zbirka prima do 100 osvrta. Ako je privatna zbirka puna, student može osloboditi mjesto ili odmah opozvati dijeljenje uz posebnu potvrdu trajnog brisanja. U Studio prelazi samo broj podijeljenih osvrta. Tekst se otvara zasebno. |
| 37, 38, 40 | Komentar uz metodologiju, poziv na tumačenje istog odlomka ili bilješka uz perspektivu čitanja prolaze kroz pregled prije slanja. Poziv za tumačenje ne uključuje nastavnikovu privatnu poruku. U ranijim krugovima nastavnik može ponovno pročitati svoj odgovor i kad student nije odgovorio. |
| 41 | Nacrt prijedloga čuva se zasebno za svaki odlomak u otvorenom pregledu. **Nastavnik → Prenesi oba prijedloga u komentar** prenosi oba prijedloga u obrazac za pregled prije slanja. |
| 51 | Radni stol pri prvom otvaranju prikazuje tablicu iz predaje ili prvu povezanu s odlomkom. Nastavnik može odabrati privatnu tablicu i otvoriti je izravno iz prikazanog stupca. |
| 55, 56, 57 | **Prikaži kao student** prikazuje pitanje i citat bez slanja. Na zaključanoj predaji odaberi **Nastavnik → Prenesi pitanje u komentar** za pripremu komentara. Student može uz obrazloženje izdvojiti dokaz iz rada. Kod ponovljenog navoda provjeravaju se odlomak i položaj. Običan odgovor ostaje čitljiv bez potvrđenog dokaza. Nastavnik može tražiti suprotno stajalište i zaključiti vježbu. |

Privatni sadržaj i nacrti ne šalju se automatski drugom računu. Pokrivenost ulaza u 60 funkcija ne potvrđuje svaki korak između uloga.

### Provjera prijavljenog pregleda s izmišljenim podacima

`teacher-signed-actions.mjs` učitava sedam poglavlja i 18 odlomaka iz ZIP-a u nastavnički pregled uz simulirani API. Provjerava 60 brojeva, privatno spremanje i izvoz te pripremu komentara. Za portfelj otvara dijalog tipkovnicom, potvrđuje prazan popis i provjerava povratak fokusa. Dodatno provjerava šest stalnih stavki izbornika, premještanje radnje za dodavanje slajda nakon izrade prvoga, uvoz prve tablice, povratak iz opisa privatnosti bez gubitka unosa i upozorenje o potpisu u slijepom pregledu. Za vršnjačku recenziju otvara isti alat na oglednom radu i provjerava da se stvarna uloga nije promijenila. Ova provjera mjeri ponašanje. Za usporedbu piksela na istom oglednom radu služe zasebne skripte niže.

```sh
node scripts/teacher-signed-actions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
VIEW_WIDTH=400 REPORT_DIR=viz-out/teacher-signed-mobile node scripts/teacher-signed-actions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
```

Za izravnu usporedbu početnih zaslona prijavljenog nastavnika i ZIP-a dodaj `COMPARE_SIGNED=1` ispred svake naredbe. Skripta tada otvara 49 alata na predanoj V3 i uspoređuje neizrezane snimke. Obje strane imaju isti naslov, naslove poglavlja i tekst odlomaka. Studentski podaci, izvori, stanje alata i ovlasti mogu se razlikovati. Razlike ostaju u rezultatima. Nakon usklađivanja iscrtavanja slojeva, karte i oznaka odlomaka 10 od 49 prikaza na računalu i 10 od 49 prikaza na mobitelu potpuno se podudara sa ZIP-om. Preostalih 78 prikaza ima barem jedan različit piksel. Te razlike obuhvaćaju i podatke koji u stvarnom radu nisu unaprijed popunjeni. Broj jednakih prikaza ne mjeri dovršenost radnji.

Za dodatnu dijagnostiku koristi `COMPARE_SIGNED=same-input`. U toj provjeri izvorni prikaz iz ZIP-a u memoriji čita model iste testne predaje bez unaprijed unesenih oglednih sadržaja. Ovlasti, naredbe, stilovi i prikaz ostaju odvojeni. Snimke i rezultati imaju zasebna imena. U toj usporedbi potpuno se podudaralo 41 od 49 prikaza na računalu i 43 od 49 na mobitelu. Rezultat se ne ubraja u izravnu usporedbu s izvornim ZIP-om.

### Novi rad bez odlomaka

U `teacher-work.spec.ts` testovi `all 60 entries` na obje širine upisuju broj svake funkcije, tipkom Enter otvaraju alat, uspoređuju naslov s rezultatom pretrage, provjeravaju da alat prikazuje sadržaj i vraćaju se u imenik. Ukupno je 60 stavki za 49 različitih ekrana. To provjerava otvaranje. Za radnje unutar alata služe zasebni scenariji.

Testovi u `teacher-studio-research.spec.ts` provjeravaju dolazak prvog odlomka dok je otvoren izbornik nastavnika, dok se pretražuje imenik i tijekom unosa tablice. Provjera čuva tekst i položaj pokazivača. Komentar i reprodukcija dobivaju oznaku stvarnog odlomka. Priprema komentara ne šalje poruku studentu.

### Usporedba nakon radnji

Za ponavljanje usporedbe unutarnjih prikaza na istoj testnoj predaji pokreni obje naredbe iz korijena repozitorija uz pokrenutu lokalnu aplikaciju. Podaci su izmišljeni.

```sh
COMPARE_SIGNED=steps VIEW_WIDTH=1440 REPORT_DIR=viz-out/steps-desktop node scripts/teacher-signed-actions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
COMPARE_SIGNED=steps VIEW_WIDTH=400 REPORT_DIR=viz-out/steps-mobile node scripts/teacher-signed-actions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
```

U datoteci `steps.json` svaki od 159 koraka ima broj funkcije i redni broj unutar nje. `immediate` uspoređuje neizrezane snimke nakon iscrtavanja. Ako je vidljiva privremena poruka, `status` bilježi novu usporedbu nakon što poruka sama nestane. Inače se zadržava prva usporedba. Rezultati se ne pribrajaju početnim zaslonima. Slijed zadržava posljedice ranijih radnji, uključujući odabrani odlomak, podatke i fokus.

Kad se snimke razlikuju, `geometry` u istom zapisu prikazuje koliko kontrola imaju oba prikaza (`shared`), koje su dostupne samo u aplikaciji ili samo u prototipu (`appOnly`, `zipOnly`) te kojima se promijenio položaj ili veličina (`moved`). Četiri vrijednosti su vodoravni i okomiti položaj, širina i visina u CSS pikselima. Skripta uparuje elemente prema oznaci radnje, identifikatoru, nazivu ili vrsti elementa i rednom broju pojavljivanja. Ako se promijeni redoslijed, provjeri odgovaraju li parovi istim radnjama. Jednaki položaji ne mijenjaju rezultat usporedbe snimki.

Početno mjerenje na reviziji `4e4c511d` obuhvatilo je 318 koraka na izmišljenoj predaji V3 u Chromiumu. Zasebna snimka aplikacije postoji i kada isti postupak nije dostupan nastavniku u ZIP-u.

| Rezultat nakon radnje | 1440 × 900 | 400 × 900 |
| --- | ---: | ---: |
| Usporedivi parovi | 141 | 141 |
| Jednaki odmah | 96 | 106 |
| Jednaki nakon nestanka poruka | 104 | 114 |
| Razlika ostaje | 37 | 27 |
| Bez para | 18 | 18 |

Polje `preparation` označava različitu pripremu na dvije strane. U alatu 28 provjera se u ZIP-u pokreće bez privatnog priloga (`audit-without-attachment`). U alatu 58 student u ZIP-u priprema isti slajd iz istog odlomka, a potom se za izlaganje i izlazak vraća uloga nastavnika (`student-created-slide`). Od šest dodatnih parova podudaraju se četiri prikaza pri ulasku u izlaganje i izlasku iz njega. U alatu 28 aplikacija i dalje pokazuje neslaganje vrijednosti 38 i 39 u privatno povezanim podacima. U ZIP-u bez priloga nema tog upozorenja.

Dodatni testovi provjeravaju povratak na izvorni odabir nakon pregleda prenesene kopije (7), upozorenje o potpisu u slijepom pregledu (13), prijenos samo prijepisa u komentar (16), zasebne nacrte odgovora (37, 41), povratak iz izvora izračuna i filtriranje grafikona (47, 48) te odvojena pitanja za slajd i obranu (55–58).

Koraci bez usporedivog para snimki navode se posebno. `app` označava provjeru posebne radnje prijavljenog korisnika. `different-flow` znači da ista naredba u ZIP-u nije bila dostupna ili nije izvršena u zadanom roku. `previous` označava sljedeće korake iste funkcije nakon tog prekida. Aplikacija nastavlja svoj slijed i pri izostanku para. Pokretanjem bez `COMPARE_SIGNED` provjeravaju se spremanje, dijalozi i povratak fokusa. Za korake bez para provjeravaju se i konkretni ishodi u aplikaciji, uključujući promjenu vrijednosti s 38 na 39, bilješku uz hipotezu, povezani odlomak i skrivanje privatnih bilješki pri izlaganju.

Za usporedbu oglednih kartica pokreni iste naredbe uz `COMPARE_SIGNED=previews` i zaseban izlazni direktorij. Uloga studenta u novoj kartici uspoređuje se s izvornim primjerom u istoj ulozi. Provjeravaju se slijepi pregled, procjena, vršnjački pregled, tumačenje odlomka, smjerovi dorade, izlaganje i šest radnji od sastavljanja slajda do završetka prezentacije. S neovisno dodijeljenim oznakama slijepog pregleda podudaralo se 11 od 12 parova na svakoj širini. Za ponovljivu usporedbu oglednih kartica skripta u njima generira iste testne oznake. Oznake u prijavljenom pregledu ostaju nepromijenjene. Ovi se parovi ne uračunavaju u prikaze prijavljene uloge. Za povratak iz pregleda recenzenta u slijedu `steps` obje strane sada otvaraju pregled i vraćaju se u nastavnički prikaz.

### Ranija usporedba prije premještanja dodatnih radnji u izbornike

Na istoj izmišljenoj predaji V3 u Chromiumu ponovljeno je svih 159 koraka na svakoj širini. Usporedba obuhvaća cijeli prozor bez maskiranja teksta, gumba i fokusa. Od 64 prethodno različite snimke sada se **9 podudara**, a **55 se razlikuje**. Svih 218 prethodno jednakih parova ostalo je jednako nakon nestanka poruka.

| Rezultat | 1440 × 900 | 400 × 900 |
| --- | ---: | ---: |
| Jednaki odmah | 102 | 111 |
| Jednaki nakon nestanka poruka | 109 | 118 |
| Razlika ostaje | 32 | 23 |
| Bez nastavničkog para | 18 | 18 |

- **34-3** na računalu te **34-4, 34-5, 47-1 i 48-1** na obje širine sada su jednaki. Izračun koristi lokalnu kopiju. Uvoz i uklanjanje izvorne tablice i dalje navode gdje se čuvaju privatni podaci.
- **41-2** zadržava pripremu komentara. Kad gumbi prijeđu u novi red, prikaz za studenta dolazi prvi i u vizualnom redoslijedu i pri kretanju tipkom Tab. Promjena širine čuva fokus. U alatima **37, 38 i 41** nepotpun unos vraća fokus na polje koje treba ispraviti.
- **13 i 23** čuvaju fokus pri promjeni odlomka ili kriterija. Nakon potvrde procjene tipkovnicom fokus prelazi na rezultat, a pri otvaranju novog kruga na prvu mogućnost ocjenjivanja.
- **60** ima odvojene gumbe za odlomak i komentar. Na 320, 400 i 735 px test provjerava dodirna područja od najmanje 44 × 44 px i najmanje 8 px razmaka. Privatni zapis i dalje je označen kao privatan.

Za preostalih 55 razlika vrijede stavke iz početnog popisa u nastavku, uz izuzetak devet prethodno navedenih podudarnosti. Zasebne provjere 36 koraka bez nastavničkog para ostaju izvan ukupno 282 usporedive snimke.

### Pregled 64 razlike iz početnog mjerenja

Nakon početnog mjerenja izračun, ponavljanje izračuna i prikaz grafikona koriste lokalnu kopiju vidljivih vrijednosti. Klik na oznaku kopije objašnjava gdje se čuvaju privatni podaci. Izvorna tablica i bilješke ostaju odvojene od lokalnog izračuna. Testovi u `analysis-copy.dom.test.ts` provjeravaju promjenu izvora prije spremanja, ponovni izračun i uklanjanje izvora.

Prvi broj označava alat, drugi radnju iz [scenarija](../scripts/teacher-signed-actions.mjs). Svaki navedeni korak broji se jednom po označenoj širini. Uspoređuje se cijeli prozor, bez maskiranja obavijesti i bez dopuštenog odstupanja. Polje `controls` u `steps.json` za različite parove čuva redoslijed, natpise, vrijednosti i stanja kontrola u sadržaju alata. To pomaže razlikovati promjenu teksta od promjene dostupne radnje. Sam popis kontrola ne potvrđuje cijeli postupak.

| Koraci | Širina u px | Broj | Što se razlikuje |
| --- | --- | ---: | --- |
| 7-4 | 1440 | 1 | Nakon zatvaranja kopije podnožje opisuje privatni pregled izvornog rada. Ispravljen je pogrešan prikaz da je kopija još otvorena. |
| 13-1 | 1440 | 1 | Oznaka rada i obavijest o privatnom nacrtu u slijepom pregledu. |
| 13-2, 13-4 | obje | 4 | Upozorenje da se pri dijeljenju komentara otkriva ime nastavnika. |
| 14-2, 21-2, 22-1 | obje | 6 | Na zaključanoj predaji pomoć i priprema obrane ostaju privatne. Studentski odgovor nije zatražen. |
| 16-1 | 1440 | 1 | Objašnjenje gdje ostaju snimka i prijepis. |
| 16-2 | obje | 2 | Privatni prijepis uz mogućnost pripreme komentara bez slanja snimke. |
| 23-1, 23-2 | obje | 4 | Privatnost procjene, zaključani kriterij i upute za novi krug. |
| 25-1 | obje | 2 | Nastavnik na privatnoj kopiji priprema oba prijedloga. |
| 28-2 | obje | 2 | Povezani prilog u aplikaciji otkriva neslaganje 38 → 39. Kad se i u ZIP-u poveže ista tablica, upozorenje i snimka se podudaraju. |
| 34-1, 34-2 | obje | 4 | Uvoz CSV-a opisuje privatnu kopiju i dostupnost podataka. |
| 34-3 | 1440 | 1 | Naslov privatne analitičke kopije. |
| 34-4, 34-5, 47-1, 48-1, 48-2 | obje | 10 | Privatna i lokalna analitička kopija imaju različit naziv. U 48-2 aplikacija dodatno omogućuje uređivanje ćelije C2 i drukčije označava uklanjanje privatne tablice. |
| 37-2 | 1440 | 1 | Tko vidi procjenu metode. |
| 37-3, 38-1, 38-2 | obje | 6 | Privatna procjena i zasebne radnje spremanja i dijeljenja tumačenja. |
| 41-1 | 400 | 1 | U početnom mjerenju razlikovala su se dva piksela na rubu fokusa. |
| 41-1 | 1440 | 1 | Uputa za privatnu pripremu prijedloga. |
| 41-2 | obje | 2 | Dodatna mogućnost pripreme komentara. |
| 55-1, 55-2, 56-1, 56-2, 57-1, 57-2 | 1440 | 6 | Druga kartica prikazuje ogledni rad. Predana verzija ostaje odvojena od primjera za dvije uloge. |
| 55-2 | 400 | 1 | Pitanje uz zaključanu predaju može se pripremiti kao komentar. |
| 60-1, 60-2, 60-3, 60-4 | obje | 8 | Putovnica razlikuje privatni zapis, pripremu komentara i izvoz. Razlikuju se brojač i veličine dodirnih područja. |

### Provjere 36 koraka bez nastavničkog para

Svaki red uključuje obje širine. Istovjetan ishod u drugoj ulozi ne dokazuje da nastavnik ima isti zaslon.

| Koraci | Broj | Što se provjerava |
| --- | ---: | --- |
| 3-1 do 3-6, 28-1 | 14 | Otvaranje uvoza, naziv i sadržaj CSV-a, retci, veza s vrijednošću 38, unos i primjena broja 39 te vezanje uz odlomak. Student u ZIP-u i nastavnik na privatnoj kopiji prolaze zasebne postupke. |
| 11-3 | 2 | Otvaranje i zatvaranje upute o privatnosti, povratak fokusa te očuvanje naziva i opisa kriterija. |
| 13-3 | 2 | Upozorenje o potpisu povezano je s poljem. Nacrt ostaje nakon ponovnog učitavanja. |
| 24-1 do 24-4 | 8 | Odabir hipoteze i drugog odlomka s nalazom, privatna bilješka i spremanje. Nakon učitavanja vraćaju se obje veze i bilješka, a pitanje za studenta ostaje prazno. |
| 30-1 | 2 | Otvaranje portfelja i filtra vještina, izostanak privatnih bilježaka i povratak fokusa u Studio. |
| 58-1 do 58-4 | 8 | Isti odlomak, tema i početna polja, označena rečenica, naslov i bilješke te tekst i tema spremljenog slajda. Provjerava se i početna oznaka teksta nakon odabira istog odlomka. Izlaganje skriva bilješke, a uređivanje ih vraća i nakon učitavanja. |

Za provjeru unosa na potpuno novom studentskom radu koristi `COMPARE_SIGNED=tables` uz `STUDENT_DIST`. Skripta kroz sučelje otvara prazan rad, unosi isti odlomak i uspoređuje polja, retke i ćelije tablice u obje uloge. `cross-role-tables.json` zasebno bilježi i usporedbu cijelih zaslona različitih uloga.

Za provjeru položaja kontrola uz isti prilog koristi `AUDIT_STUDENT_DIST` bez `STUDENT_DIST`. Usporedba zadržava osnovni rezultat s različitim prilozima. Zatim izvorna studentska stranica prolazi uvoz, izmjenu i povezivanje broja. Skripta privremeno dodaje upravo tu tablicu i veze u nastavnički prototip za korak 28-2, provjerava upozorenje o brojevima 38 i 39 te uspoređuje neizrezane snimke i položaje svih kontrola. Rezultat se zapisuje pod `attachedAudit`. Prije nastavka vraćaju se izvorni podaci prototipa da se ne promijeni Radni stol.

```sh
for width in 400 1440; do
  COMPARE_SIGNED=steps VIEW_WIDTH="$width" REPORT_DIR="viz-out/geometry-$width" \
    AUDIT_STUDENT_DIST=../Ductura_Studio_60/Student/dist \
    node scripts/teacher-signed-actions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
done
```

Na 400 px dodatno se provjeravaju prijepis (16-2) i Putovnica (60-1 do 60-4), a na 1440 px uputa i obrana (14-2, 21-2 i 22-1). Za svaku od tih radnji `aligned` broji zajedničke kontrole s potpuno jednakim položajem i veličinom. Nedostaje li očekivana kontrola ili se razlikuje i djelić CSS piksela, provjera se prekida. Gumbi prijepisa i Putovnice na mobitelu visoki su 43 px. Testovi u pregledniku provjeravaju i reagira li svaki gumb na dodir 22 px iznad i ispod središta.

Za dodatnu provjeru tablica postavi `STUDENT_DIST=../Ductura_Studio_60/Student/dist` uz svaku naredbu za `steps` i odaberi zaseban izlazni direktorij. Datoteka `table-cross-role.json` bilježi sedam provjera. Taj niz mijenja i kasniji sadržaj radnog stola pa se rezultati ne pribrajaju osnovnoj usporedbi. Datoteka `slide-cross-role.json` bilježi četiri provjere izrade slajda. Za ostalih 14 koraka provjerava se ponašanje same aplikacije. Sve se provjere izvode s lokalnim testnim odgovorima API-ja.

### Preostale razlike pri istoj predaji

Na računalu se razlikuju alati 1, 3, 13, 16, 24, 28, 55 i 60. Na mobitelu se 16 i 55 podudaraju na prvom zaslonu. Karta i hipoteze opisuju stvarne privatne oznake nastavnika, a uvoz u alatima 3 i 28 ne pretpostavlja da je student povezao broj s retkom tablice. Oznaka rada u slijepom pregledu generira se zasebno. Snimke, zaključana predaja i privatna putovnica imaju upute za prijavljenu ulogu. Usporedba čuva te razlike. Ulaz u svaki alat ne dokazuje da je svaka moguća radnja jednaka.

### Snimke nastavničkog pregleda s testnim podacima

| Nakon klika | Računalo | Mobitel |
| --- | --- | --- |
| Komentar na cijeli rad | [1440](design/teacher-studio/inner/comment-1440.png) | [400](design/teacher-studio/inner/comment-400.png) |
| Odabir verzije | [1440](design/teacher-studio/inner/versions-1440.png) | [400](design/teacher-studio/inner/versions-400.png) |
| Pretraga odlomaka | [1440](design/teacher-studio/inner/search-1440.png) | [400](design/teacher-studio/inner/search-400.png) |
| Prikaz rada | [1440](design/teacher-studio/inner/appearance-1440.png) | [400](design/teacher-studio/inner/appearance-400.png) |
| Plan dorade | [1440](design/teacher-studio/inner/plan-1440.png) | [400](design/teacher-studio/inner/plan-400.png) |
| Pregled plana za studenta | [1440](design/teacher-studio/inner/preview-1440.png) | [400](design/teacher-studio/inner/preview-400.png) |

Snimke prikazuju aplikaciju s izmišljenom predajom i testnim odgovorima poslužitelja. Ova skupina služi ručnom pregledu stvarnih obrazaca. Zasebna usporedba s izvornikom koristi isti ogledni sadržaj i iste uloge iz ZIP-a.

### Rezultati usporedbe na oglednom radu

| Provjera u Chromiumu | 1440 × 900 | 400 × 900 | Ukupno |
| --- | ---: | ---: | ---: |
| Početni prikazi | 51 | 51 | 102 |
| Pregled rada nakon radnji u 34 scenarija | 220 | 226 | 446 |
| Unutarnji prikazi 49 alata Studija | 112 | 112 | 224 |

[Kontrolni zbrojevi 670 parova nakon radnji](design/teacher-studio/interaction-hashes.json) bilježe zajednički SHA-256 za izvorni PNG i PNG iz aplikacije kad su datoteke jednake. Prvi dio ključa označava širinu, ostali dijelovi navode scenarij ili alat, korak i radnju. Primjerice, `400-plans-10-_reviewText` označava deseti korak provjere plana na mobitelu. U pregledu radnji sat se pomiče istim koracima u oba konteksta kako privremena obavijest ne bi nestala usred snimanja. U Studiju se snima cijeli vidljivi prozor jer promjena veličine zatvara kružni izbornik.

### Kako ponoviti usporedbu nakon klika

Potrebni su raspakirani ZIP, instalirani Chromium za Playwright i lokalno pokrenuta produkcijska izgradnja web-aplikacije. Pokreni iz korijena repozitorija, uz prilagodbu putanje i porta.

```sh
node scripts/teacher-review-interactions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
node scripts/teacher-studio-interactions.mjs ../Ductura_Studio_60/Nastavnik/dist http://127.0.0.1:9342
```

Skripte otvaraju dva odvojena konteksta preglednika. Jedan prikazuje izvorne datoteke iz ZIP-a, drugi posluženi ogledni rad. Oba imaju isti sat, fontove, lokalni jezik, širinu i gustoću piksela. Uspoređuju se snimke PNG bez dopuštenog odstupanja, vidljiv tekst i vrijednosti kontrola. Pregled provjerava i lokalnu pohranu. Izvješća u `viz-out` sadrže oznake koraka i kontrolne zbrojeve. Kod razlike skripte spremaju obje snimke i stanja te završavaju s pogreškom.

Usporedbe vrijede za izvedene korake na izmišljenom radu. [Pregled prijavljenog nastavnika](../packages/app/e2e/teacher-work.spec.ts), [prilozi i slajdovi](../packages/app/e2e/teacher-studio-media.spec.ts) te [fokus i povrat izmjena](../packages/app/e2e/teacher-studio-writing.spec.ts) imaju i zasebne provjere ponašanja.

## Vizualna provjera oglednog rada

| Prikaz iz lokalnog produkcijskog izdanja | Računalo | Mobitel |
| --- | --- | --- |
| Mentorski pregled | [1440](design/teacher-studio/sample-1440-review.png) | [400](design/teacher-studio/sample-400-review.png) |
| Studio | [1440](design/teacher-studio/sample-1440-home.png) | [400](design/teacher-studio/sample-400-home.png) |

[Rezultati po prikazu i kontrolni zbrojevi snimki](design/teacher-studio/comparison.json) obuhvaćaju 102 para snimki. Uspoređeni su početni pregled, naslovnica Studija i početni prikaz svakog od 49 alata na 1440 × 900 i 400 × 900 px. U Chromiumu su za svaku usporedbu korišteni jednaki ogledni podaci iz ZIP-a, fiksno vrijeme i početne vrijednosti generatora, učitani fontovi i zaustavljene animacije. Izvorna stranica i verzija koju poslužuje Next.js dale su jednake PNG datoteke za svih 102 para. Svaki je zbroj zajednički za par. Rezultat se odnosi na ta početna stanja i dimenzije. Zasebne snimke pregleda s podacima iz testnog API-ja nalaze se na kraju dokumenta.

## Analiza prije izmjena

Usporedba izvora od 13. prosinca 2026. obuhvaća stanje aplikacije na [05253b5](https://github.com/ductura/Institution_front_web_chrome/commit/05253b5) prije izmjena nastavničkog pregleda. Popis u prilogu i datoteka `60-funkcija.md` iz ZIP-a jednaki su bajt po bajt. Opisuju 60 radnji u 49 prikaza za obje uloge.

## Podudarnost paketa

Na [glavnoj grani organizacijskog repozitorija](https://github.com/ductura/.github/tree/3fef9be0175d3da8fe34e6f4a755dde991e60fba/prototipovi/nastavnik) nalaze se dva starija HTML prototipa. [PR #191](https://github.com/ductura/.github/pull/191) sadrži [popis kontrolnih zbrojeva V2.1](https://github.com/ductura/.github/blob/33e9a8d9fb998367a49a8fcbe84136fa88ad11ea/prototipovi/editor-nastavnik-v21/SHA256SUMS.txt), ali u toj grani nema same mape `editor-nastavnik-v21/dist`.

| Usporedba s kontrolnim zbrojevima V2.1 | Nalaz za `Nastavnik/dist` u ZIP-u |
| --- | --- |
| Isti sadržaj | 13 datoteka, uključujući osnovne stilove, fontove, ogledni tekst, `ui.js`, `review.js` i radionicu |
| Različit sadržaj | `index.html` i `main.js` |
| Dodatno u ZIP-u | 40 datoteka u podmapi `studio` |

SHA-256 za `Ductura_Studio_60_Claude_Code.zip` iznosi `c7cf17b4067853ee8a86651f0495eca0f4c4c03b88e66ef816c9c8dc3b6fec31`.

## Kako čitati usporedbu

Za 43 radnje pronađen je dio postupka, za 16 traženi postupak nije potvrđen, a u jednoj se podudara opisani korak studentske vježbe (br. 22). To nije procjena postotka dovršenosti nastavničkog pregleda.

**Ista radnja** znači da kod pokriva opisani korak u navedenoj ulozi. **Djelomično** označava srodan postupak s navedenom razlikom. **Nepotvrđeno** znači da u pregledanom kodu nema dovoljno dokaza za opisani korak. Poveznice otvaraju datoteke na početnoj reviziji. Nalazi se temelje na čitanju koda i ne potvrđuju vizualnu jednakost ni ponašanje dvaju prijavljenih korisnika na poslužitelju.

U ZIP-u zamjena uloge služi isprobavanju na istom uređaju. U aplikaciji [nastavnički pregled](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/work/pages.tsx) provjerava pristup i čita odabrani rad. Zajednička pohrana iz oglednog primjera ne smije zamijeniti te provjere.

### Rad i izvori

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 1 | Karta argumenata | Djelomično | Pitanje rada i hipoteze. Nije potvrđena karta veza tvrdnji s dokazima. [ThreadAndWizard](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/assist/ThreadAndWizard.tsx) |
| 2 | Izvor uz tekst | Djelomično | Čitanje PDF-a i spremanje citata sa stranicom. Nije potvrđen povratak mentora na označeno područje. [PdfReaderHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/pdf-reader/PdfReaderHost.tsx) |
| 3 | Povezane vrijednosti | Nepotvrđeno | Veza ćelije s navodom u radu i potvrda promjene. |
| 4 | Raspored poglavlja | Djelomično | Premještanje poglavlja u nacrtu. Nije potvrđen zaseban mentorski prijedlog rasporeda. [TableOfContentsHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/toc/TableOfContentsHost.tsx) |
| 5 | Pojmovnik | Djelomično | Pojmovi i kratice s objašnjenjem. Nisu potvrđeni prijevod i zaseban nastavnički popis. [DraftPanelHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/draft-panel/DraftPanelHost.tsx) |
| 6 | Pojmovnik | Djelomično | Provjera različitih zapisa. Nije potvrđena pretraga prema vlastitim oblicima pojma. [pregled-tools](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/right/pregled-tools.ts) |
| 7 | Nastavi na uređaju | Nepotvrđeno | Prijenos odlomka u JSON-u i otvaranje zasebne kopije na drugom uređaju. |
| 8 | Usporedno čitanje | Djelomično | Usporedba kraja i početka susjednih poglavlja. Nije potvrđeno povezano pomicanje proizvoljnog para. [pregled-tools](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/right/pregled-tools.ts) |
| 9 | Popisi i numeriranje | Djelomično | Numerirani popisi slika, tablica i ispisa. Nije potvrđen isti izvoz s formulama. [SheetToc](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/toc/SheetToc.tsx) |
| 10 | Uloga odlomka | Djelomično | Uloge poglavlja. Nije potvrđeno označavanje pojedinih odlomaka prema ulozi. [advice](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/assist/advice.ts) |

### Procjena i dorada

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 11 | Kriteriji i procjene | Djelomično | Izrada kriterija. Nije potvrđena veza pojedinog kriterija s više odlomaka. [RubricField](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/rubric/RubricField.tsx) |
| 12 | Kriteriji i procjene | Nepotvrđeno | Čitanje samo odlomaka povezanih s odabranim kriterijem. |
| 13 | Slijepi pregled | Nepotvrđeno | Nastavničko čitanje sa skrivenim identitetom uz objavu osvrta. Vršnjačka recenzija ima druge sudionike. |
| 14 | Smjernice za doradu | Djelomično | Uputa i rok dorade. Nije potvrđeno postupno otkrivanje koraka. [RevisionSection](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/revision/RevisionSection.tsx) |
| 15 | Smjernice za doradu | Nepotvrđeno | Primjena iste smjernice na drugom odlomku uz obrazloženje. |
| 16 | Glasovna bilješka | Djelomično | Diktiranje u tekst komentara. Nije potvrđeno dijeljenje zvučnog zapisa. [CommentsPanel](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/comments/CommentsPanel.tsx) |
| 17 | Bilješka rukom | Nepotvrđeno | Rukopisna oznaka sa sačuvanim prikazom odlomka. |
| 18 | Mjerila i primjeri | Djelomično | Preuzimanje kriterija iz drugog zadatka i prikaz studentu. Dodjela zasebnom radu nije potvrđena. [RubricTake](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/rubric/RubricTake.tsx) · [RubricCard](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/student/rubric/RubricCard.tsx) |
| 19 | Mjerila i primjeri | Nepotvrđeno | Obrazloženi primjer pridružen pojedinom kriteriju. |
| 20 | Priprema za pregled | Djelomično | Pregled i zahtjev za doradu. Nije potvrđen isti kontrolni popis spremnosti. [MentorCard](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/mentor/MentorCard.tsx) · [RevisionSection](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/revision/RevisionSection.tsx) |

### Obrana, suradnja i podaci

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 21 | Proba obrane | Djelomično | Studentska vježba s mjeračem vremena i odgovorom na uređaju. Slanje mentoru nije potvrđeno. [DefensePanel](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/mentor/DefensePanel.tsx) |
| 22 | Proba obrane | Ista radnja | Ista radnja u studentskoj vježbi. Prvotni odgovor i odgovor na novu pretpostavku prikazani su odvojeno. [DefensePanel](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/mentor/DefensePanel.tsx) |
| 23 | Kriteriji i procjene | Djelomično | Procjena nastavnika po kriteriju. Nije potvrđeno otkrivanje nakon dviju neovisnih potvrda. [RubricMarks](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/work/rubric/RubricMarks.tsx) |
| 24 | Hipoteze | Djelomično | Pregled pojavljivanja hipoteza u poglavljima. Nije potvrđena prijava s revizijama. [ThreadAndWizard](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/assist/ThreadAndWizard.tsx) |
| 25 | Dva mentora | Nepotvrđeno | Usuglašavanje dvaju mentorskih savjeta uz isti odlomak. |
| 26 | Vršnjački pregled | Djelomično | Dodjela i anonimna recenzija. Nije potvrđeno vraćanje osvrta na doradu prije odgovora autora. [OverviewPanel](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/peer-review/OverviewPanel.tsx) · [ReviewPage](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/student/peer-review/ReviewPage.tsx) |
| 27 | Dosljednost rada | Djelomično | Provjera dosljednosti, brojeva bez izvora i nastavnički nalazi. Nije potvrđena ista usporedba uvoda i zaključka. [pregled-tools](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/right/pregled-tools.ts) · [model](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/work/text-checks/model.ts) |
| 28 | Podaci i dokazi | Djelomično | Uvoz CSV-a za analizu. Nije potvrđena veza ćelije s brojem u odlomku. [parse-csv](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/analysis/dataset/parse-csv.ts) |
| 29 | Ploča za konzultacije | Nepotvrđeno | Zajednička ploča s karticama, crtanjem i izvozom u SVG. |
| 30 | Portfelj napretka | Djelomično | Izvoz predanih radova za portfelj. Nije potvrđeno mentorovo komentiranje odabranih osvrta. [PortfolioExport](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/student/portfolio/PortfolioExport.tsx) |

### Pisanje i provjera tvrdnji

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 31 | Dvije verzije | Djelomično | Usporedba poslanih verzija. Nisu potvrđene inačice A i B pojedinog poglavlja uz potvrdu autora. [Compare](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/n11/Compare.tsx) |
| 32 | Pitanja iz uvoda | Djelomično | Provjera povratka na pitanje rada. Nije potvrđena veza triju odabranih mjesta i filtar otvorenih pitanja. [advice](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/assist/advice.ts) |
| 33 | Bez ovog izvora | Nepotvrđeno | Privremeno isključivanje izvora s prikazom posredne i izravne potpore. |
| 34 | Živi izračuni | Djelomično | Formule i nastavnički pregled tablice. Nije potvrđena usporedba rezultata s navodom u tekstu. [FormulaBar](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/sheet/FormulaBar.tsx) · [SheetReview](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/work/sheet/SheetReview.tsx) |
| 35 | Sažetak na dva jezika | Djelomično | Provjere obaju sažetaka. Nije potvrđena usporedba brojeva, imena i izraza između jezika. [rehearsal-model](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/src/components/editor/submission-rehearsal/rehearsal-model.ts) |
| 36 | Polica odlomaka | Djelomično | Odlaganje i vraćanje teksta na položaj kursora. Nije potvrđena zaštita komentiranog odlomka pri premještanju. [SelectionBubbleHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/selection-bubble/SelectionBubbleHost.tsx) · [left-insert](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/left/left-insert.ts) |

### Mentorstvo

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 37 | Prvo metodologija | Nepotvrđeno | Procjena metode prije otkrivanja rezultata za određenu verziju. |
| 38 | Što smo razumjeli? | Nepotvrđeno | Dvije neovisno potvrđene interpretacije istog odlomka i zajednička bilješka. |
| 39 | Uputa za grupu | Djelomično | Pregled i stvarna objava grupi. Povlačenje i studentsko označavanje dovršenih koraka nisu potvrđeni. [CourseAnnouncements](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/n04/announcements/CourseAnnouncements.tsx) |
| 40 | Perspektive čitanja | Djelomično | Privatne mentorske bilješke. Nije potvrđen odabir aspekta čitanja i dijeljenje uz odlomak. [MentorNotes](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/mentorships/MentorNotes.tsx) |
| 41 | Smjerovi dorade | Nepotvrđeno | Odabir između više smjerova dorade uz studentovo obrazloženje. |
| 42 | Praćenje dogovora | Djelomično | Dogovoreni zadaci i promjene od pregleda. Nije potvrđena veza pojedinog dogovora s obje inačice ulomka. [AgreedTasks](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/mentorships/AgreedTasks.tsx) · [ChangesSinceReview](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/changes-since-review/ChangesSinceReview.tsx) |

### Literatura i istraživanje

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 43 | Matrica literature | Djelomično | Bilješke o izvorima. Nije potvrđena usporedna matrica s izvozom u CSV. [SourceNotebookHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/source-notebook/SourceNotebookHost.tsx) |
| 44 | Odnosi među izvorima | Nepotvrđeno | Obrazloženi odnos dvaju izvora. |
| 45 | Kontekst citata | Djelomično | Provjera navoda i stranica PDF-a. Nije potvrđen zajednički prikaz okolnih rečenica uz odlomak. [QuoteReviewCard](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/stem/QuoteReviewCard.tsx) · [PdfReaderHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/pdf-reader/PdfReaderHost.tsx) |
| 46 | Dnevnik odluka | Nepotvrđeno | Dijeljenje obrazloženih istraživačkih odluka. |
| 47 | Ponovi istraživanje | Djelomično | Ponovni izračun analize na odabranom skupu. Nije potvrđeno praćenje razlika po koracima postupka. [AnalysisPage](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/analysis/AnalysisPage.tsx) |
| 48 | Podrijetlo grafikona | Djelomično | Izrada niza vrijednosti grafikona iz tablice. Nije potvrđen povratak s filtrirane vrijednosti na izvorne ćelije. [table-chart](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/table/table-chart.ts) |

### Čitanje i rad na uređajima

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 49 | Pisanje i fokus | Djelomično | Skrivanje bočnih ploča. Nije potvrđeno kretanje po istaknutim rečenicama. [focus-mode](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/src/components/editor/layout-prefs/focus-mode.ts) |
| 50 | Prostorni pregled | Djelomično | Preslagivanje poglavlja tipkama. Nije potvrđen prostorni prikaz minijatura. [TableOfContentsHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/toc/TableOfContentsHost.tsx) |
| 51 | Radni stol | Djelomično | Postavke ploča. Nije potvrđen raspored kartica teksta, podataka, izvora i bilježaka po ulozi. [PanelSettings](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/src/components/editor/layout-prefs/PanelSettings.tsx) |
| 52 | Pisanje i fokus | Djelomično | Radnje uz odabir i kontekstni izbornik. Nije potvrđen kružni izbornik na dugi pritisak. [SelectionBubbleHost](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/selection-bubble/SelectionBubbleHost.tsx) |
| 53 | Pisanje i fokus | Djelomično | Mobilna traka iznad tipkovnice. Nije potvrđena promjena skupa radnji prema naslovu, tablici i odlomku. [quick-tools](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/toolbar/quick-tools.ts) |
| 54 | Pisanje i fokus | Djelomično | Studentski podsjetnik i nastavak u poglavlju. Nije potvrđen zaseban podsjetnik mentora. [AssistCards](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/editor/assist/AssistCards.tsx) |

### Obrana i završetak rada

| Br. | Radnja | Podudarnost | Nalaz i izvor |
| --- | --- | --- | --- |
| 55 | Obrana uživo | Djelomično | Slanje poziva s pitanjima. Nije potvrđena obrana uživo između kartica. [InterviewPage](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/interview/InterviewPage.tsx) |
| 56 | Obrana uživo | Djelomično | Studentovo objašnjenje uz pitanje. Nije potvrđena predaja točnog raspona rečenice kao dokaza. [StudentInterview](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/student/interview/StudentInterview.tsx) |
| 57 | Obrana uživo | Nepotvrđeno | Mentorov zahtjev za suprotan stav tijekom obrane i zaključivanje obrane. |
| 58 | Prezentacija rada | Djelomično | Izrada i pregled slajdova. Nije potvrđena veza pitanja na slajdu s izvornim odlomkom. [SlideEditor](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/slides/editor/SlideEditor.tsx) · [SlidesReview](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/slides/SlidesReview.tsx) |
| 59 | Proba predaje | Djelomično | Proba bez predaje s pregledom dijelova i provjera. Nije potvrđena ista procjena prijeloma. [SubmissionRehearsal](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/src/components/editor/submission-rehearsal/SubmissionRehearsal.tsx) |
| 60 | Putovnica rada | Djelomično | Etape, verzije i prenosivi zapis. Nije potvrđen zajednički sažetak odluka kao u Studiju. [WorkMilestones](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/teacher/work-milestones/WorkMilestones.tsx) · [PortableRecord](https://github.com/ductura/Institution_front_web_chrome/blob/05253b538990192b901e9f95811831400bd9ee5f/packages/app/src/host/student/portable-record/PortableRecord.tsx) |

## Pregled s podacima iz testnog API-ja

Na ruti `/aplikacija/nastavnik/rad/[id]` korišten je izmišljeni rad iz paketa u testnom odgovoru aplikaciji. Broj i datum predaje dolaze iz testne potvrde aplikacije. Primjer ima pet komentara i nema zabilježenih sesija. U stvarnom pregledu prikazuje se sadržaj otvorenog rada. Snimke su iz Chromiuma, na hrvatskom, uz visinu prozora od 900 px.

| Prikaz | Računalo | Mobitel |
| --- | --- | --- |
| Referenca iz ZIP-a | [1440](design/teacher-studio/ref1440.png) | [400](design/teacher-studio/ref400.png) |
| Grafitni okvir i bijeli list | [1440](design/teacher-studio/teacher1440.png) | [400](design/teacher-studio/teacher400.png) |
| Svijetli okvir i tamni list | [1440](design/teacher-studio/light1440.png) | [400](design/teacher-studio/light400.png) |
| Studio uz provjereni tekst | [1440](design/teacher-studio/studio1440.png) | [400](design/teacher-studio/studio400.png) |

U prikazu s podacima aplikacije ostaju stvarni datumi i verzije, nazivi dostupnih alata i metapodaci koje poslužitelj vraća za svaki komentar. Oznaka na kartici uključuje ili isključuje otvoreni komentar iz lokalnog plana. Prikaz studenta samo skriva nastavničke ploče. Zamjena uloga dostupna je na oglednom radu. Puna usporedba i reprodukcija stvarnih predaja dostupne su i na dosadašnjim zaslonima.

## Provjera funkcija

- [Studijski testovi](../packages/app/e2e/teacher-studio.spec.ts) prate svih 60 brojeva do 49 prikaza, obranu s dokazom i suprotnim stavom u drugoj kartici, učitani PDF i odvojenost nacrta od ogledne predaje.
- [Testovi pregleda](../packages/app/e2e/teacher-work.spec.ts) pokrivaju prijelaz u Studio s ovlašteno pročitanim tekstom, povratak na alate aplikacije, fokus tipkovnice i očuvanje neposlanog komentara. U lokalnoj provjeri s PostgreSQL-om i dva testna računa nastavnik je spremio skicu komentara za cijeli rad, ponovno je otvorio i poslao. Iz komentara je pripremio plan s rokom i zasebno potvrdio zahtjev za doradu. Student je primio obavijest i predao V2. Nastavnik je u istoj kartici otvorio V1 i usporedio je s V2.
- U lokalnim provjerama ZIP-a prošlo je 12 skupina. U lokalnom testnom okruženju prilagođeni su putanje do primjera i ikona, podaci o domaćinu i adresi stranice, odabir polja početnog odlomka te čitanje izvora zvučnog elementa. Odvojeno su u Chromiumu provjereni učitavanje zvuka, spremanje i povratak na označeno mjesto druge stranice PDF-a, preslagivanje te vraćanje sadržaja nacrta.
- [Razgovor na otvorenom radu](../packages/app/e2e/teacher-student-sync.spec.ts) provjerava komentar uz odlomak i odgovor u dva odvojena preglednička konteksta s testnim odgovorima ustanove. Odvojeno je isti slijed provjeren na lokalnom poslužitelju s PostgreSQL-om 17, simulatorom AAI i dva izmišljena računa. Student je primio obavijest, odgovor stigao nastavniku, a druga izmjena teksta pojavila se bez ponovnog učitavanja. Nakon ponovnog otvaranja rada vraćen je i nastavnikov privatni pojam iz Studija.
- **Povrat cijelog rada** otvara redovitu ponovnu predaju s izjavom, pregledom i potvrdom. **Odgovor na pojedinačni zahtjev za doradu** ostaje odvojen postupak. Novi tekst nakon povratka zamjenjuje posljednju provjerenu predaju tek kad ga uređivač objavi.
- Ove provjere ne potvrđuju da se svih 60 radnji može razmijeniti između stvarnih korisnika. Ocjenjivanje, obrana i vršnjački pregled iz ogledne radionice ne objavljuju automatski podatke drugoj osobi.
