# Ogledni radovi po studiju i vođene vježbe u editoru

**Status** · Plan za raspravu, 15. prosinca 2026.
**Cilj** · U „Moji radovi → Primjer” student otvara cjelovit rad za svoj studij i vrstu rada. Može ga slobodno istražiti ili uz čarobnjak sam proći od prvog odlomka do povratnih informacija i probne predaje.

## 1. Kako odabrati pravi primjer

1. Ponuditi ustanovu, fakultet ili odjel, studij, smjer ako postoji, vrstu rada i jezik. Predložiti poznate vrijednosti iz konteksta studenta. Omogućiti promjenu bez promjene stvarnog upisa.
2. Prikazati samo primjenjive kombinacije. Smjer dobiva zaseban primjer kada se razlikuju pravila, metoda, očekivani rezultat ili stručni sadržaj. Ako su jednaki, dva smjera mogu dijeliti pregledani rad uz izričitu poveznicu u katalogu.
3. Razlikovati i oblike rada unutar istog studija. Na novinarstvu, primjerice, tekstualni rad i audiovizualni projekt traže različite primjere i priloge.
4. Uz primjer prikazati studij, vrstu, jezik, izvor uputa, datum provjere i što je prilagođeno. Ako nema točnog podudaranja, ponuditi jasno označen opći primjer i mogućnost prijave nedostajućeg programa. Opći primjer nikad ne predstavlja službene upute fakulteta.
5. Kad student ima više studija ili dvije važeće inačice pravila, tražiti izbor. Zapamtiti ga za idući posjet i omogućiti povratak na odabir.

## 2. Polazište i stvarna pokrivenost

U [katalogu profila](../../packages/app/public/ogledni-rad/profiles.js) na reviziji `0600d8366e271cbe688c4995887d973a8883f8ad` postoji 140 zapisa u `units` i 499 profila. Svih 499 uključuje i druge vrste radova. Oznaku `verified` ima 36 profila, `partial` 461, a `research` 2. To su statusi podataka o pravilima. Broj napisanih i pregledanih oglednih radova treba pratiti zasebno.

| Vrsta rada | Profili s tom vrstom | Različite ustanove ili sastavnice | Profili s oznakom `verified` |
| --- | ---: | ---: | ---: |
| Završni | 156 | 110 | 12 |
| Diplomski | 212 | 128 | 18 |
| Specijalistički | 26 | 20 | 5 |
| Doktorski | 58 | 54 | 1 |

Jedan profil može sadržavati više vrsta i programa. Zbrajanje redaka ne daje broj potrebnih rukopisa. Za svaku vrstu filtrirati `profiles` po `kind`, brojiti jedinstvene `u` te provjeriti `status`.

- [ ] Usporediti katalog s popisima studija i važećim pravilnicima ustanova. Zabilježiti izvor, datum primjene, iznimke za smjer te tko je obavio provjeru.
- [ ] Voditi evidenciju po kombinaciji ustanove, studija, smjera, vrste, jezika i inačice pravila. Svaka kombinacija ima oznaku primjenjivosti, ID profila, ID rukopisa, stanje sadržaja, stanje vodiča, odgovornu osobu i datum sljedeće provjere.
- [ ] Odvojeno izvještavati o broju primjenjivih kombinacija, potvrđenih pravila, pregledanih rukopisa i potpuno dostupnih vježbi. Nepoznate kombinacije ostaju otvorene za provjeru.
- [ ] Kod promjene pravilnika označiti pogođene primjere za novu provjeru. Sačuvati prethodne verzije za studente na koje se još primjenjuju.

## 3. Što znači cjelovit ogledni rad

Svaki rad mora imati vlastitu temu, smisleno pitanje ili stručni problem, obrazloženu metodu, rezultate ili izrađen proizvod, raspravu, ograničenja, zaključak i provjerljivu literaturu. Opseg i redoslijed odrediti prema provjerenim uputama. Svaki podatak u tekstu mora odgovarati prikazu u tablici, slici i prilogu.

| Vrsta | Što student treba vidjeti u cijelom radu |
| --- | --- |
| Završni | Jasno ograničen problem, primjenu osnovne metode i zaključak koji slijedi iz prikazanih nalaza. |
| Diplomski | Obrazložen odabir metode, samostalnu analizu, odnos prema literaturi i ograničenja rezultata. |
| Specijalistički | Konkretan problem iz prakse, usporedbu rješenja, obrazloženu preporuku i način procjene učinka. |
| Doktorski | Pregled istraživačke praznine, metodološko obrazloženje, provjerljiv postupak, raspravu o doprinosu i ograničenjima. Pedagoški primjer jasno označiti kao takav. |

**Sadržaj prema području i pravilima**

- Urediti naslovnicu, sažetke i ključne riječi, sadržaj, stilove naslova, numeraciju, prijelome, popise slika i tablica, priloge te izjave gdje su propisane.
- Ugraditi stvarne uređive tablice, slike, grafikone, jednadžbe, fusnote, navode, unakrsne poveznice i bibliografiju gdje su akademski opravdani. Svaki prikaz dobiva naziv, broj, izvor, objašnjenje u tekstu i pristupačan opis gdje je primjenjivo.
- Za kvantitativni rad povezati skup podataka, izračun, grafikon i tumačenje. Za humanistički rad povezati izvorni odlomak, kritičko čitanje, bilješku i bibliografiju. Za tehnički ili umjetnički projekt priložiti nacrt, rezultat i dokumentiran proces.
- Alat koji ne pripada odabranom radu pokazati u zasebnoj vježbi. Primjerice, student može isprobati fusnotu i kada se za njegov rad koristi drugi način citiranja.
- Pisati originalne nastavne rukopise. Koristiti provjerljive izvore i vlastite ili licencirane ilustracije s evidencijom prava. Simulirane podatke i povratne informacije jasno označiti. Ne izmišljati izvore, terenska istraživanja, odobrenja ili znanstvene rezultate. Ne unositi stvarne studentske radove ni osobne podatke u testne materijale.

## 4. Čarobnjak u stvarnom editoru

Polazište su [vodič iz Mojih zadataka](../../packages/app/src/host/student/home/Guide.tsx) i [postojeći ogledni editor](../../packages/app/app/ogledni-rad/page.tsx). Na ulazu ponuditi **Vodi me korak po korak**, **Istraži samostalno** i **Nastavi vježbu** kad postoji spremljen napredak. Student može izabrati pojedinu temu. Cijeli obilazak je izborni.

| Cjelina | Radnja u editoru | Kako se vidi rezultat |
| --- | --- | --- |
| Profil i struktura | Provjeri odabrana pravila, dodaj poglavlje i promijeni razinu naslova. | Naslov se pojavljuje na pravom mjestu u sadržaju. |
| Pisanje | Uredi odlomak, primijeni stil, poništi i vrati izmjenu. | Student uspoređuje odlomak prije i poslije. |
| Izvori | Dodaj provjereni izvor, umetni navod sa stranicom i osvježi literaturu. | Navod i bibliografska jedinica odgovaraju odabranom stilu. |
| Prilozi i bilješke | Dodaj tablicu, sliku s opisom, poveznicu, fusnotu ili jednadžbu prema profilu. | Provjeri broj, upućivanje iz teksta i prikaz pri izvozu. |
| Mentorska povratna informacija | Otvori označeno mjesto, odgovori na probni komentar i doradi tekst. | Odgovor i promjena ostaju povezani s odgovarajućim odlomkom. |
| Verzije i reprodukcija | Spremi kopiju, usporedi verzije i pregledaj nastanak odlomka ako je ta opcija dostupna. | Student prepoznaje vlastitu izmjenu i može se vratiti pisanju. |
| Provjera i izvoz | Ispravi namjerno ostavljen propust u vježbi, pregledaj dokument i izvezi podržane formate. | Ponovno otvori izvoz i provjeri raspored, priloge i izvore. |
| Predaja i dorada | Pošalji probnu kopiju, pregledaj potvrdu, simuliraj povrat na doradu i ponovnu predaju. | Prikaži razliku između kopije za pregled i završnog zaključavanja. Omogući novi pokušaj. |

**Potpuna pokrivenost opcija**

- [ ] Popisati sve studentske naredbe iz alatnih traka, izbornika, kontekstnih radnji, tipkovničkih prečaca i mobilnih ploča. Usporediti stvarni editor i ogledni rad. Svaku razliku evidentirati kao zadatak.
- [ ] Za svaku naredbu upisati stabilan ID, preduvjete, objašnjenje, cilj u sučelju, korake za računalo i mobitel, očekivani rezultat, povrat na početno stanje i provjeru. Prikazati kada je opcija nedostupna i zašto.
- [ ] Svaki korak ističe stvarnu kontrolu i nudi jednu radnju. Primjerice, nakon umetanja navoda provjeriti njegovu vezu s izvorom. Sam klik na „Dalje” ne potvrđuje izvršenje. Preskočeni koraci ostaju dostupni.
- [ ] Uključiti napredak po cjelinama, Natrag, Dalje, Preskoči, Izađi, Ponovi i nastavak. Odvojiti napredak vodiča od privremenog teksta. Nakon zatvaranja kartice ponuditi odgovarajući pripremljeni korak bez obećanja povrata izgubljenog teksta.
- [ ] Na mobitelu otvoriti odgovarajuću ploču prije isticanja alata. Uputa ne smije prekriti cilj, tipkovnicu, odabrani tekst ili potvrdu. Podržati navigaciju tipkovnicom, čitač zaslona i smanjenu animaciju.
- [ ] Pri dodavanju naredbe provjera prijavljuje nepokrivene opcije. Potpunost se može označiti tek kad svaka primjenjiva opcija ima provjerenu vježbu.

## 5. Izvedba i redoslijed

1. **Inventar.** Provjeriti stvarni sadržaj [sadašnjeg primjera](../../packages/app/public/ogledni-rad/sample.js), popis profila i dostupne alate. Izraditi tablicu pokrivenosti i popis nedostajućih funkcija. To je prvi samostalan zadatak.
2. **Jedan cjelovit pilot.** Predlaže se FPZG, politologija, diplomski rad. Doraditi postojeću temu o političkoj participaciji mladih, provjeriti literaturu, pripremiti označen skup podataka, tablicu i grafikon. Usporediti izračune i izvoz. Provesti sve cjeline čarobnjaka.
3. **Provjera razlika.** Na FPZG-u dodati završni rad iz novinarstva, specijalistički rad iz odnosa s javnošću i doktorski rad iz politologije. Zatim provjeriti jedan tehnički i jedan umjetnički studij prije širenja na ostale ustanove.
4. **Širenje po studijima.** Za svaki novi skup provjeriti izvore pravila, napisati sadržaj, obaviti stručni i urednički pregled, povezati vježbe, provjeriti mobilni prikaz i izvoz. Procjenu rada i rokova izraditi nakon pilota na temelju stvarnog utroška.
5. **Održavanje.** Odvojiti katalog pravila, rukopise s prilozima i korake vodiča. Učitavati samo odabrani rad i potrebne priloge. Dijeliti isti editor i funkcije s redovnim radovima. Svaka vježba radi na zasebnoj kopiji bez stvarne predaje, slanja poruka ili upisa u akademsku evidenciju.

## 6. Kada je primjer spreman

- [ ] Stručni pregledavatelj potvrdio je područje, sadržaj i metodologiju, a urednik izvore, prava, terminologiju i podudaranje s pravilima.
- [ ] Isprobani su točan profil, djelomičan profil, nepoznati smjer, više upisa i promjena pravila. Neprovjerena kombinacija ima vidljivu oznaku.
- [ ] Provjereni su početak, preskakanje, nastavak, ponavljanje i povratak na izvornu kopiju. Nema izmjena stvarnog rada ni stvarnih poruka mentoru.
- [ ] Na računalu, mobitelu od 320 i 390 px, fizičkom iPhoneu i tabletu provjereni su unos, otvorena tipkovnica, čitljivost priloga i probna predaja.
- [ ] DOCX i PDF pregledani su nakon izvoza, uključujući prijelome, fusnote, popise i citate. Za nepodržane mogućnosti otvoren je zadatak i ograničenje je vidljivo prije izvoza.
- [ ] Prije širenja pilot prolazi zajednički pregled na localhostu. Objavu i spajanje odobriti zasebno.
