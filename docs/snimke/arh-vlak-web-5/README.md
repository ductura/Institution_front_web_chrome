# Snimke vlaka `arh-vlak-web-5`

Snimljeno u Chromiumu, gustoća 2, na 1440, 1250, 1050 i 400 px, u svijetloj i tamnoj temi. Podaci su iz testnih fixtura. Ime datoteke: `<zaslon>-<prije|poslije>-<širina>-<tema>.png`. „Prije” je main bez ovog vlaka. Zasloni bez oznake `prije` ili `poslije` snimljeni su ranije na istoj grani i pokazuju samo novo stanje.

Ni na jednoj snimci nema vodoravnog pomicanja stranice.

## Izmjereno: prije i poslije

| Zaslon | Prije | Poslije |
| --- | --- | --- |
| `dnevnik-operatera` | bez stavke „Pravni dodaci” u izborniku | stavka dodana; stilovi i visina isti |
| `dnevnik-ustanove`, `radnje-operatera` | cijeli dnevnik javlja da se ne može učitati | tablica s nazivima radnji i filtrima; naslov isti (48 px, na 400 px 30 px) |
| `odluka-o-radu` | „Predaja 2 · V9” | „Predaja 2, V9”; stilovi isti |
| `profil-postavke` | 16 izbornika, 19 polja | 13 izbornika, 16 polja: maknute su postavke koje ništa ne čita; stranica kraća 250 do 282 px, stilovi polja isti |
| `profil-stanje` | visina poruke na 400 px: 20,9 px | 41,8 px, jer dulja poruka ide u dva retka; pismo i boja isti |
| `student-kolegiji` | izbornik s tri točke „Više” (44×44) | maknut |
| popis etapa | gumb 113,8×44 (400 px: 113,8×24) | isto, snimke jednake u svakom pikselu |
| izbor osobe pri imenovanju | | isto, snimke jednake u svakom pikselu |

## Nakon spajanja maina (50e99deb)

Snimke su u [`parovi-nakon-maina/`](parovi-nakon-maina), jedna datoteka po zaslonu, širini i temi: lijevo „Prije”, desno „Poslije”. „Prije” je main f7db8383, „Poslije” je spajanje c642f797. Od f7db8383 do 50e99deb main na ovim zaslonima nije promijenio izgled. Za ove zaslone vrijede ove snimke, a ne ranije iz ove mape. Ni jedan zaslon nema vodoravno pomicanje.

| Zaslon | Prije | Poslije |
| --- | --- | --- |
| Dnevnik radnji: izgled | bez kartica, dani kao skupine (#2895) | isto |
| Dnevnik radnji: uvod | „Tko je što radio: administrator fakulteta, referada i operater. Samo čitanje, bez podataka o studentima.” | „Zabilježene radnje administratora fakulteta, referade i operatera. Popis ne obuhvaća svaku radnju ni sve starije radnje. Samo čitanje, bez podataka o studentima.” Stranica je zato viša: 23 do 25 px na 1050, 1250 i 1440, 45 px na 400 |
| Dnevnik radnji: nova ili nepoznata vrsta radnje | cijeli dnevnik se ne učita, piše da trenutačno nije moguće učitavanje | popis se prikaže; 16 novih vrsta ima hrvatski naziv, nepoznata piše „Druga zabilježena radnja” |
| Dnevnik radnji operatera: uvod | „… s filtrima po ustanovi, radnji, osobi i onome na što se radnja odnosi. Samo pregled.” | „… Uvođenje ustanova, potvrde alarma i obrada prijava problema nisu u ovom dnevniku. Samo pregled.” Visina ista |
| Dnevnik radnji operatera: razdoblje | dani po UTC-u | dani po satu ustanove (Europe/Zagreb) |
| Radnje operatera: uvod | „Što je operater radio na vašoj ustanovi. Vidite samo zapise svoje ustanove. Samo pregled.” | „Zabilježene radnje operatera koje se odnose na vašu ustanovu. Popis ne obuhvaća svaku radnju operatera. Samo pregled.” Stranica viša 23 do 25 px, na 400 px 35 px |
| Radnje operatera: nazivi | „Alarm”, „Prijava”, „Pristup za podršku” | „Potvrda alarma”, „Korištenje koda za administraciju”, „Obrada prijave problema” |
| Sve stranice operatera na 1050, 1250 i 1440 | – | nova stavka „Pravni dodaci” u traci |
| Pravni dodaci | stranica nije postojala | nova stranica |
| Postavke profila (nastavnik, student) | s postavkama koje se nisu koristile | kraće, te su postavke uklonjene |
| Moji kolegiji (student) | izbornik „…” | izbornik uklonjen |

Susjedni zasloni: 99 zaslona na 4 širine i u 2 teme (792 para), spajanje c642f797 prema mainu 50e99deb. Jednako je 685 parova. Od 107 različitih 104 su zasloni iz tablice i nova stavka u traci operatera. Preostala 3 su trenutak snimanja: značka zvonca na `nastavnik-Merlin` i pomak teksta vodiča od 1 px na dva zaslona rada na 400 px. Spajanje nije pomaknulo stilove drugih zaslona.

## Izmjereno: potvrde

Na 400 px `pravni-dodaci-potvrda`, `prekid-zamjene-potvrda`, `tema-potvrda` i `suglasnost-potvrda` stoje u sredini, a potvrde na zaslonu rada idu preko cijelog zaslona.

| Zaslon | Od 1050 px | 400 px |
| --- | --- | --- |
| `etapa-potvrda` | 520×148, u sredini | 368×900 |
| `objava-razine-potvrda` | 520×180, u sredini | 368×900 |
| `pravni-dodaci-potvrda` | 542×270 (1250 i 1050: 480×239), u sredini | 368×316 |
| `prekid-zamjene-potvrda` | 588×209 (1250 i 1050: 520×185), u sredini | 368×282 |
| `tema-potvrda` | 588×170 (1250 i 1050: 520×150), u sredini | 368×225 |
| `suglasnost-potvrda` | 588×195 (1250 i 1050: 520×173), u sredini | 368×225 |

`etapa-potvrda` nema snimku „prije”. Na starom buildu izmjereno je da potvrda nije u sredini: margina 523,7 / 16 / 16 px umjesto automatske, na 1440 px pomak 888 px vodoravno. Uzrok je pravilo okvira zaslona koje mijenja marginu izravnoj djeci odjeljka; potvrde su zato izvan odjeljka. `objava-razine-potvrda`, `pravni-dodaci`, `pravni-dodaci-potvrda`, `prekid-zamjene-potvrda`, `tema-potvrda` i `suglasnost-potvrda` novi su pa nemaju „prije”.

## Preostale razlike

| Gdje | Razlika | Porijeklo | Stanje |
| --- | --- | --- | --- |
| zaslon rada, 400 px, `etapa-potvrda` i `objava-razine-potvrda` | potvrda je široka 368 px umjesto 400, desno ostaje pruga od 32 px | `Dialog.module.css` u `packages/ui` ograničava širinu jače nego pravilo mobilnog pregleda; isto je na mainu | nije popravljeno, `packages/ui` mijenja Design Studio |
| isti zaslon, 400 px | naslov, tekst i gumbi razmaknuti su po visini cijelog zaslona | isto pravilo mobilnog pregleda | nije popravljeno |

Usporedba s vanjskim uzorom nije rađena: vlak popravlja postojeće zaslone, a uzor za njih nije zadan.
