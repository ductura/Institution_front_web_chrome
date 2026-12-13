# Dodatak Ducture za Word

Zadatak PROC-DODATAK-WORD (nalog na Ductus#2074). Dodatak za Word (Office Add-in, Office.js, ploča zadatka) povezuje **jedan** dokument u Wordu s radom u Ducturi i šalje samo ono što nabraja ugovor `addin-link-v1` u `ductura/Institution_server` (`docs/contracts/addin-link-v1.md`, API 1.253.0, PROC-DODATAK-SRV). Radi u Wordu za Windows, Mac i web. Temelj je Ustav v1.13 (C-14 „Rad pisan izvan Ducture”, C-45, N-1). Do pravnog mišljenja i DPIA-e radi samo s izmišljenim podacima; prijem je na poslužitelju uključen samo u lokalnoj, CI i staging izgradnji. Objava u AppSource i Danielov tenant nisu dio zadatka: za demo se manifest učitava ručno (sideload).

## Ponašanje

- **Ploča „Ductura”.** Otvara se gumbom Ductura na kartici Polazno. Poslužuje je Ductura sa svog izvora (`/aplikacija/dodatak-word`), pa zahtjevi idu na isti izvor kroz generirani klijent (`src/client/api.ts`), bez CORS-a.
- **Uparivanje kodom.** Student u Ducturi, na stranici zadatka „Poveži dokument iz Worda”, dobije kod (8 znakova, 10 minuta, jednokratan) i upiše ga u ploču. Kod se provjerava na računalu (abeceda i duljina kao na poslužitelju) prije slanja na `addin.pair.post` s `application: "word"`.
- **Stalno vidljiv pokazatelj.** Dok je dokument povezan, na vrhu ploče stoji „Ductura bilježi ovaj dokument” (ostaje vidljiv i kad se ploča pomiče) sa stanjem slanja.
- **Samo ovaj dokument.** Ploča čita samo tijelo dokumenta u kojem je otvorena (`Word.run` → `document.body.text`) i događaje promjene odlomaka tog dokumenta (WordApi 1.6). Bez tih događaja tekst se usporedi pri svakom razmaku. Ništa drugo: ni odabir, ni međuspremnik, ni drugi dokumenti. Manifest traži `ReadWriteDocument`, jer ga Office traži za Wordov aplikacijski API (`Word.run`) i kad se samo čita; kod ploče ništa ne piše u dokument.
- **Snimke** (`kind: "snapshot"`, `trigger: "interval"`): odmah nakon uparivanja i svake dvije minute ako se tekst promijenio; nikad dvije unutar 10 s (429 čeka razmak). Tekst ima jedan oblik kraja retka. Tekst dulji od 1 000 000 kodnih točaka, s NUL znakom ili osamljenim surogatom ne šalje se i ne skraćuje: ploča kaže zašto.
- **Prekid veze.** Gumb „Prekini vezu” (uz potvrdu) odmah zaboravlja token i ništa se više ne šalje. Ako student vezu prekine u Ducturi, poslužitelj vraća 401 i ploča vezu zaboravlja i kaže to.
- **Popis poslanog.** Ploča pokazuje do 50 najnovijih snimki poslanih s ovog računala (vrijeme i broj znakova, nikad tekst); sve zapise student vidi u Ducturi.
- **Office.js i preglednik.** Office.js pri pokretanju postavlja `history.pushState` i `replaceState` na `null`, a Nextov usmjerivač ih zove; stranica ih zato sačuva prije Office.js i vrati nakon njega (`SAVE_HISTORY`, `RESTORE_HISTORY`, s nonceom stranice). Word se provjerava tek nakon `Office.onReady()`, jer Office.js Wordovu biblioteku učitava zasebno.
- **Ponovno otvaranje.** Veza se čuva u pohrani preglednika na izvoru Ducture, po adresi dokumenta: token i identifikatori, nikad tekst. Ništa se ne upisuje u sam dokument, pa kopija datoteke ne nosi token. Dokument koji nikad nije spremljen nema adresu: veza traje dok je ploča otvorena.
- **Jezik.** Hrvatski kad Word govori hrvatski (`Office.context.displayLanguage`), inače engleski (`src/messages.hr.ts`, `src/messages.en.ts`).

## Struktura

| Putanja | Sadržaj |
| --- | --- |
| `src/kod.ts`, `src/snimka.ts` | provjera koda i teksta snimke |
| `src/office.ts` | jedino mjesto koje dira Office.js (čitanje tijela, događaji promjene) |
| `src/posluzitelj.ts`, `src/veza-api.ts` | dvije rute dodatka kroz generirani klijent; token samo u zaglavlju `Authorization` |
| `src/pohrana.ts` | veza i popis poslanog na ovom uređaju |
| `src/stroj.ts` | stanje ploče bez Reacta i Office.js |
| `src/Okno.tsx`, `src/OknoWord.tsx` | ploča (komponente iz `@ductura/ui`) i njezino spajanje sa stvarnim Office.js |
| `manifest/manifest.template.xml`, `scripts/build_manifest.py` | manifest za sideload |
| `test/lazni-office.ts` | lažni Office.js i Word (broji čitanja) |

Stranicu ploče montira `packages/app/app/dodatak-word/page.tsx`; ikone su u `packages/app/public/dodatak-word/`. Pravila sigurnosti stranice (`src/middleware.ts`) samo toj stranici dopuštaju okvir Office za web (`frame-ancestors`).

## Naredbe

```bash
pnpm --filter @ductura/dodatak-word run test        # vitest (lažni Office.js, axe ploče) i python3 unittest (manifest)
pnpm --filter @ductura/dodatak-word run manifest -- --origin https://<izvor Ducture>   # dist/ductura-word.xml
```

Sideload za demo: Word za web → Umetanje → Dodaci → Moji dodaci → Prenesi moj dodatak; Word za Windows i Mac preko zajedničke mape ili `office-addin-dev-settings sideload` (vidi Microsoftove upute). Office učitava dodatke samo preko https-a, pa lokalni stog na `http://localhost:8000` treba https ispred sebe (npr. staging).

## Poznate granice

- Office.js ploči ne javlja ni lijepljenje ni spremanje datoteke, pa dodatak za Word ne šalje zapise `paste` ni snimke `save` i ne nagađa ih (ugovor ih dopušta; proširenje za LibreOffice ih šalje).
- Snimka je tekst tijela dokumenta; fusnote, zaglavlja, podnožja i tekstni okviri nisu u njoj.
- Prekid u ploči zaboravlja token na računalu; da veza istekne i na poslužitelju, student je prekida i u Ducturi (ugovor nema rutu prekida s tokenom).
- Učitavanje Office.js s Microsoftove adrese i rad u stvarnom Wordu nisu provjereni u CI-ju; testovi rabe lažni Office.js.
