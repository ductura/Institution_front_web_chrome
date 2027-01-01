# Ručna provjera pristupačnosti (WEB-1805, M11.6)

Kontrolni popis za vlasnika. Automatska provjera (`pnpm --filter @ductura/app run test:a11y`) pokriva axe razina A i AA, naslov stranice i vidljiv fokus na svim glavnim ekranima. Ne zamjenjuje čitač zaslona. Dok sve stavke ispod nisu zapisane, izjava ostaje „djelomično usklađena” (`COMPLIANCE` u `app/(host)/pristupacnost/statement.ts`).

Okruženje: Chrome na računalu, NVDA (Windows) i VoiceOver (macOS), lokalni stog s lažnim OIDC-om i izmišljenim računima `demo-student`, `demo-teacher` i `demo-admin`. Uz svaku stavku upiši datum, čitač i ishod (prolazi / ne prolazi + opis).

## 1. Ljuska (svaka uloga)

- [ ] Prvi Tab vodi na logotip; bočna navigacija čita se kao „Bočna navigacija” s popisom stavki, trenutačna stavka najavljena je kao trenutačna stranica.
- [ ] Ispod 800 px gumb izbornika najavljuje „otvoreno/zatvoreno”; Esc zatvara izbornik i fokus se vraća na gumb.
- [ ] Prekidač teme najavljuje svoje stanje; nakon promjene teme fokus ostaje na prekidaču.
- [ ] Poveznice „Kako Ductura radi” i „Izjava o pristupačnosti” dostupne su s tipkovnice i otvaraju svoju stranicu.
- [ ] Odjava: dijalog zadržava fokus, Esc ga zatvara, fokus se vraća na gumb odjave.

## 2. Student

- [ ] Moji zadaci: naslovi kolegija i zadataka čitaju se kao naslovi; rok se čita cijelim datumom.
- [ ] Upis kodom: pogreška (krivi kod, istekao kod) najavi se bez pomicanja fokusa i povezana je s poljem.
- [ ] Obavijest zadatka: potvrda je gumb s jasnim imenom; nakon potvrde stanje se najavi.
- [ ] Editor: list papira čita se kao polje za uređivanje s imenom rada; traka alata je traka alata, strelice se kreću po gumbima, stanje gumba (uključeno/isključeno) se najavljuje.
- [ ] Editor: promjena stanja spremanja („Sinkroniziram”, „Spremljeno na poslužitelju”, „Spremljeno na uređaju”) najavi se bez prekidanja pisanja.
- [ ] Editor: druga kartica s istim radom najavljuje blokadu.
- [ ] Predaja: koraci (izjava, pregled, slanje, potvrda) najavljuju trenutačni korak; potvrda predaje čita se cijela.
- [ ] Dnevnik pristupa i reprodukcija: tablica ima zaglavlja; reprodukcija se može zaustaviti s tipkovnice (WCAG 2.2.2).

## 3. Nastavnik

- [ ] Moji kolegiji i radovi uz mentora: popisi se čitaju kao popisi, poveznice imaju ime rada.
- [ ] Novi zadatak: svako polje ima oznaku; pogreške obrasca najavljuju se i vode na polje.
- [ ] Zbirni pregled: studenti zadatka čitaju se kao popis; poveznica „Otvori rad” ima ime studenta.
- [ ] Rad uživo i potvrda predaje: zaključano stanje najavi se tekstom, ne samo bojom.

## 4. Administrator ustanove

- [ ] Kolegiji: izrada kolegija najavljuje pogrešku i uspjeh; gumb tijekom slanja najavljuje zauzetost.
- [ ] Korisnici i pravila: tablice i obrasci kao gore.

## 5. Opće

- [ ] Uvećanje preglednika na 200 % i 400 %: ništa se ne reže i ne preklapa (WCAG 1.4.4, 1.4.10). Pazi na redak računa u uskoj bočnoj traci („Student · Postavke profila · Odjava”) na 1250 px.
- [ ] Razmak teksta (WCAG 1.4.12): s bookmarkletom za razmak teksta sadržaj ostaje čitljiv.
- [ ] Obje teme: kontrast ilustracija na karticama kolegija s tekstom preko njih (axe ga ne može izmjeriti, „incomplete”).
- [ ] Izjava o pristupačnosti: naslovi odjeljaka mogu se preskakati tipkom H; kontakt Povjerenika za informiranje točan je na dan objave.

Nakon zapisa svih stavki bez neprolaza vlasnik odlučuje mijenja li se `COMPLIANCE` u `"full"`; to mijenja i tekst izjave i test u `statement.spec.ts`.

## 6. Editor: zapisnik prolaza čitačem (ED-POB-07)

Korak osobe prije probe na fakultetu. Prolaz se radi dvaput: NVDA (Windows) i VoiceOver (macOS). Imena, uloge i redoslijed fokusa već provjeravaju `editor-citac-put.spec.ts` i `editor-predaja-dokaz.spec.ts`; ovdje se bilježi ono što čovjek čuje. Svaki neprolaz dobiva zadatak ili popravak, s ID-om u zadnjem stupcu.

| Korak | Što se mora čuti | NVDA (datum, ishod) | VoiceOver (datum, ishod) | Zadatak |
| --- | --- | --- | --- | --- |
| Otvaranje rada | naslov rada, polje za tekst, traka alata | | | |
| Pisanje | stanje spremanja bez prekidanja, stanje gumba oblikovanja | | | |
| Komentar | „Novi komentar”, polje teksta, povratak u rad | | | |
| Predaja | naslov prozora, što predaju zaustavlja, potvrda „Predano” | | | |

## 7. Editor: zadnji upisani tekst u Firefoxu i Safariju

Korak osobe prije probe. Automatski testovi to mjere samo u Chromiumu. Provjerava se u Firefoxu i Safariju na računalu te u Safariju na iPhoneu, s izmišljenim računom i izmišljenim tekstom. Ako iPhone ne može otvoriti okolinu za provjeru, upiši „nije mjereno”.

Prije svakog retka otvori rad i pričekaj da se pokaže da je spremljen. Upiši prepoznatljivu rečenicu bez stanke i odmah, unutar sekunde, napravi radnju iz retka. Zatim se po potrebi prijavi istim računom, otvori rad u istom pregledniku (ne u privatnom prozoru) i zapiši koliko znakova rečenice nedostaje.

| Radnja odmah nakon pisanja | Očekivani ishod | Firefox (datum, ishod) | Safari, računalo (datum, ishod) | Safari, iPhone (datum, ishod) | Zadatak |
| --- | --- | --- | --- | --- | --- |
| Odjava u drugoj kartici (dijalog odjave otvori unaprijed) | Kartica s radom više ne pokazuje tekst i kaže da prijava više ne vrijedi. Nakon ponovne prijave rečenica je cijela. Ako kartica kaže „Zadnji upisani tekst nije se stigao spremiti na ovaj uređaj.”, to je neprolaz. Vrijedi od spajanja #4237. | | | | |
| Prelazak na drugu karticu ili aplikaciju, zatim prisilno gašenje preglednika nakon 5 s | Rečenica je cijela. | | | | |
| Zatvaranje preglednika usred pisanja (na iPhoneu povlačenjem iz popisa aplikacija) | Rečenica je cijela ili nedostaje najviše ono što je upisano u zadnje 2 s. | | | | |
