# Proširenje Ducture za LibreOffice Writer

Zadatak PROC-DODATAK-LO (nalog na Ductus#2064). Proširenje (`.oxt`, Python UNO) povezuje **jedan** dokument u Writeru s radom u Ducturi i šalje samo ono što nabraja ugovor `addin-link-v1` u `ductura/Institution_server` (`docs/contracts/addin-link-v1.md`, API 1.253.0, PROC-DODATAK-SRV). Temelj je Ustav v1.13 (C-14 „Rad pisan izvan Ducture”, C-45, N-1). Do pravnog mišljenja i DPIA-e radi samo s izmišljenim podacima; prijem je na poslužitelju uključen samo u lokalnoj, CI i staging izgradnji. Objava na extensions.libreoffice.org nije dio zadatka.

## Ponašanje

- **Uparivanje kodom.** Student uz rad u Ducturi dobije kod (8 znakova, 10 minuta, jednokratan) i upiše ga u proširenje klikom na pokazatelj u alatnoj traci. Kod se provjerava na računalu (abeceda i duljina kao na poslužitelju) prije slanja na `POST /api/v1/addin/pair` s `{code, application: "libreoffice"}`; zahtjev ima istek od 5 s, jer Writer za to vrijeme čeka dijalog.
- **Samo dokument u kojem je upareno.** Veza se veže za model dokumenta u čijem je prozoru kod upisan. Slušatelj spremanja i presretač lijepljenja postoje samo na tom dokumentu i uklanjaju se s prekidom veze. Drugi dokumenti se nikad ne čitaju (test `another document is never read` broji čitanja).
- **Snimke stanja** (`kind: "snapshot"`): odmah nakon uparivanja, svake dvije minute ako se tekst promijenio (`interval`) i nakon svakog spremanja datoteke (`save`). Nikad dvije unutar 10 s (granica poslužitelja, 429); snimka spremanja tada pričeka. Tekst je cijeli glavni tekst dokumenta, s jednim oblikom kraja retka.
- **Lijepljenje** (`kind: "paste"`): samo duljina, kao razlika duljine teksta neposredno prije i poslije naredbe lijepljenja. Ništa se ne mjeri naknadno, pa tekst koji student napiše poslije nikad ne postaje lijepljenje. Lijepljenje koje ne produlji tekst (slika, prazan međuspremnik, zamjena dulje oznake) nije zapis. Međuspremnik se nikad ne čita.
- **Nikad:** tipke, sadržaj međuspremnika, drugi dokumenti, drugi programi, zaslon, kamera. Tijela zahtjeva su zatvorena (`posluzitelj.py`), a token ide samo u zaglavlju `Authorization` na adresu s koje je dobiven; preusmjeravanje se ne slijedi.
- **Pokazatelj u alatnoj traci** (Writer): gumb bez slike čiji je tekst stanje veze: „nije povezano”, „povezano”, „slanje čeka vezu”, „tekst je predug za snimku”, „povezan je drugi dokument”, „veza je prekinuta”.
- **Prekid veze.** Klik na pokazatelj povezanog dokumenta nudi prekid: token se odmah zaboravlja i ništa se više ne šalje. Ako student vezu prekine u Ducturi, poslužitelj vraća 401 i proširenje vezu zaboravlja i prikazuje „veza je prekinuta”.
- **Ponovno otvaranje.** Veza se čuva u profilu korisnika LibreOfficea (`<profil>/user/ductura/veza.json`, prava 0600): adresa, token, identifikatori i URL datoteke, nikad tekst. Ponovno otvaranje iste datoteke nastavlja vezu; spremanje pod novim imenom premješta je. Dokument koji nikad nije spremljen zaboravlja se zatvaranjem.

## Struktura

| Putanja | Sadržaj |
| --- | --- |
| `messages.hr.ts` | jedini izvor tekstova (čitaju ga skener zabranjenih izraza i tekst-lint) |
| `oxt/ductura_dodatak.py` | UNO komponenta: rukovatelj protokola `org.ductura.dodatak:`, presretač lijepljenja, slušatelj dokumenta |
| `oxt/pythonpath/ductura_lo/` | logika bez LibreOfficea: `kod.py`, `tekst.py`, `posluzitelj.py`, `pohrana.py`, `veza.py`, `okolina.py`, `uno_most.py` |
| `oxt/Addons.xcu`, `oxt/ProtocolHandler.xcu`, `oxt/description.xml`, `oxt/META-INF/manifest.xml` | opis proširenja (predlošci `{{ključ}}` puni gradnja) |
| `scripts/build_oxt.py` | gradnja `.oxt` (zip, isti bajtovi za iste izvore); Python, jer čuvar `no-direct-api` u isporučenom kodu paketa ne dopušta `node:` uvoze |
| `test/lazni_uno.py` | lažni UNO sloj (`uno`, `unohelper`, `com.sun.star.*`, dokument, okvir, lanac naredbi) |
| `test/` | `*.test.mjs` (gradnja, tekstovi) i `test_*.py` (logika, klijent, komponenta iz izgrađenog `.oxt`) |

## Naredbe

```bash
pnpm --filter @ductura/dodatak-libreoffice run build   # dist/ductura-libreoffice-0.1.0.oxt
pnpm --filter @ductura/dodatak-libreoffice run test    # node --test i python3 unittest, bez LibreOfficea
```

Gradnja i testovi trebaju `python3` (3.8 ili noviji) i Node, ne LibreOffice. CI ih pokreće u `ui (unit 2/2)` (`pnpm -r run test`).

Ručna instalacija za lokalni stog: Alati → Upravitelj proširenja → Dodaj, ili `unopkg add dist/ductura-libreoffice-0.1.0.oxt`. Zadana adresa Ducture je `http://localhost:8000` (lokalni edge); adresa mora biti `https://`, a `http://` samo za `localhost`.

## Poznate granice

- Snimka sadrži glavni tekst dokumenta (`XTextDocument.getText().getString()`); fusnote, okviri, zaglavlja i podnožja nisu u njoj.
- Duljina lijepljenja je razlika duljine dokumenta: lijepljenje preko označenog teksta prijavi manje znakova. Povlačenje mišem (drag and drop) nije naredba lijepljenja i ne bilježi se.
- Prekid u proširenju zaboravlja token na računalu; da veza istekne i na poslužitelju, student je prekida i uz rad u Ducturi (ugovor nema rutu prekida s tokenom).
- Nastavnički prikaz onoga što je poslano nije dio ovog koraka (vidi ugovor, „Poznate granice”).
