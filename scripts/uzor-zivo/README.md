# Je li zaslon živ i što radi kad nešto pođe krivo

`uzor:kopiraj` donosi zaslon, `uzor:usporedi` dokazuje da izgleda isto. Ovo provjerava da stvarno radi. `uzor:zivo` i `uzor:stanja` čitaju `<zaslon>.zivo.json`, a `uzor:usporedi` ima svoj opis, `<zaslon>.usporedba.json`.

```bash
pnpm uzor:zivo <opis.zivo.json>            # radnje na stvarnom stogu + kontrole bez učinka
pnpm uzor:zivo <opis.zivo.json> --lazni    # bez stoga: samo zahtjevi, trajnost ostaje nedokazana
pnpm uzor:stanja <opis.zivo.json>          # prazno, sporo, greške, dugi nazivi, neuspjelo spremanje
```

Izlazni kod je 0 samo ako je sve izvedeno i nema nalaza. Uz `--lazni` presuda uvijek glasi „TRAJNOST NIJE DOKAZANA”.

## Što treba za pokretanje

- **Preglednik:** Chromium koji koristi Playwright ili putanja u `UZOR_PREGLEDNIK` (ista varijabla kao za `uzor:usporedi`).
- **`uzor:zivo` bez `--lazni`:** stog iz [e2e/sistem](../../e2e/sistem/README.md) (Institution_server, `packages/app`, edge Preloadera), s istim varijablama `STOG_EDGE_PORT`, `STOG_SERVER_DIR` i `STOG_PRELOADER_DIR`. Prijava ide kroz lažni AAI@EduHr. Svako pokretanje ostavi izmišljene podatke u toj bazi. `packages/app` na stogu mora biti izgrađen iz ove grane; alat to ne može provjeriti.
- **`--lazni` i `uzor:stanja`:** `--url http://127.0.0.1:5173` koristi stranicu koja već radi. Bez toga se `packages/app` izgradi i pokrene na `:5193`; `E2E_SKIP_BUILD=1` koristi postojeću izgradnju. Podatke daje lažni poslužitelj iz `packages/app/e2e/viz`.

## Opis: `<zaslon>.zivo.json`

Primjeri su u [primjeri/](primjeri/). Najkraći korisni opis:

```json
{
  "ime": "nastavnik: objave kolegija",
  "uloga": "teacher",
  "putanja": "/nastavnik/moji-kolegiji/{kolegij}/popis-studenata",
  "vrijednosti": { "kolegij": { "iz": "/api/v1/teacher/courses", "polje": "courses.0.id" } },
  "radnje": [{
    "ime": "nova objava",
    "koraci": [
      { "klikni": "button:Nova objava" },
      { "upisi": "textbox:Naslov", "tekst": "Ogledna objava {jedinstveno}" },
      { "klikni": "button:Objavi" }
    ],
    "zahtjev": "POST /api/v1/teacher/courses/*/announcements",
    "trajno": { "tekst": "Ogledna objava {jedinstveno}" }
  }]
}
```

| Polje | Značenje |
|---|---|
| `uloga` | `student`, `teacher` ili `institution_admin` |
| `vrijednosti` | dijelovi putanje koji se čitaju iz API-ja |
| `koraci` | `klikni`, `upisi` + `tekst`, `odaberi` + `vrijednost`, `ukljuci`, `iskljuci`, `pritisni`, `cekaj`. Kontrola je `uloga:točno ime`, uz `[2]` kad ih je više, ili `css:selektor`. Zadnji korak je onaj koji sprema |
| `zahtjev` | zahtjev koji mora otići i uspjeti; `*` je jedan dio putanje |
| `trajno` | što se mora vidjeti nakon osvježavanja: `tekst`, ili `kontrola` uz `ukljuceno` (true/false) ili `vrijednost`. `{jedinstveno}` je nov u svakom pokretanju |
| `pripremi` | koraci koji vrate postavku ako `trajno` već vrijedi |
| `uTijelu: false` | tekst u zahtjevu nije čitljiv (npr. zapakiran), pa se ne traži |
| `stanja` | dodatna stanja (`ime`, `koraci`) u kojima se ispituju kontrole, npr. otvoren dijalog |
| `bezUcinka` | `kontrola` i `razlog` za kontrolu koja namjerno ne radi ništa |
| `tihaCitanja` | `zahtjev` i `razlog` za čitanje čiji se neuspjeh namjerno ne prikazuje |
| `opseg` | CSS selektor zaslona, zadano `main`; ljuska izvan njega se ne ispituje |
| `bezRadnji` | razlog, za zaslon koji ništa ne sprema |

## Što se provjerava

**`uzor:zivo`.** Radnja se izvede kroz sučelje. Zahtjev mora otići, uspjeti i nositi upisani tekst. Zatim se stranica osvježi i otvori u praznom pregledniku koji dobiva samo kolačiće poslužitelja. Ako se rezultat ondje ne vidi, ostao je u pregledniku. Zatim se svaka vidljiva kontrola klikne na svježe otvorenoj stranici, uvijek uz lažni API jer bi se na stogu tako i brisalo i predavalo. Učinak je promjena stranice, zahtjev, nova adresa, preuzimanje, pomicanje, fokus ili zapis. Poveznici se gleda samo adresa.

**`uzor:stanja`.** Na 1440 i 400 px, u obje teme: puni podaci, bez podataka, dugi nazivi, spori odgovori, 500, 403 i prekid mreže za sva čitanja, te 500, 403, prekid i rad izvan mreže za svaku radnju. Na 1440 px dodatno pada svako čitanje zasebno. Nalaz je prazan zaslon, neuhvaćena greška ili greška u konzoli, učitavanje bez poruke ili bez kraja, vodoravno prelijevanje, odrezan tekst, prešućena greška, lažna poruka o uspjehu, izgubljen unos i neuspjeh bez načina za ponovni pokušaj.

## Testovi alata

`pnpm test:helpers` pokriva pravila i presudu, bez preglednika. `pnpm test:uzor-zivo` pokriva mjerenja na stranici i treba samo preglednik; nije dio CI-ja dok se ne doda posao.

## Granice

- Poruka o grešci prepoznaje se po `role="alert"` ili riječima („nije”, „greška”, „nedostupno” ...). Je li poruka jasna, procjenjuje čovjek.
- Poruka o učitavanju traži se na zaslonu u cjelini, ne za svaki dio posebno.
- „Bez podataka” su najmanji uspješni odgovori iz vektora ugovora; čitanje koje nema prazan vektor ostaje s podacima.
- Ponovni pokušaj se traži, ali se ne izvodi.
- Kontrola koja napravi pogrešnu stvar ima učinak i prolazi; ispravnost pokrivaju radnje iz opisa.
- Otvaranje stranice bez mreže pokriva `packages/app/e2e/offline-ljuska.spec.ts`.
