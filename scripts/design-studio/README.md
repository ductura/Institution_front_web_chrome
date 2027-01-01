# Design Studio 2.0 · WEB

Iz korijena WEB repozitorija uz Node 24 i instalirane ovisnosti radnog prostora pokreni

```sh
pnpm install --frozen-lockfile
RAYON_NUM_THREADS=2 node scripts/design-studio/prepare.mjs
```

Posluži `dist` na lokalnoj adresi i otvori `/web124/view.html?screen=/student/moji-zadaci&role=student&state=full`. Za ikone i ogledni rad posluži i sadržaj `packages/app/public` pod `/aplikacija`. Za Studio ugradi sadržaj iz `dist/web124` u `public/web124`, sačuvaj postojeće alate. Koristi prazan izlazni direktorij za svaku novu izgradnju kako ne bi zadržao stare resurse.

Generator čita stranice iz `packages/app/app/(host)` te uključuje ogledni rad i Wordovo okno. `full.json` bilježi Git HEAD, dostupne putanje i stanja. Za točno označavanje verzije gradi iz čiste radne kopije. Za dinamičke stranice pošalji predložak kao `screen`, a konkretan URL bez prefiksa aplikacije kao `path`. Primjer je `screen=/student/zadatak/[id]&path=/student/zadatak/1c2d3e4f-5a6b-4c7d-8e9f-0a1b2c3d4e01`.

Pregled pokreće WEB komponente i njihove stilove u pregledniku. Ugrađeni VIZ poslužitelj daje ogledne podatke, a navigaciju preuzima roditeljski okvir istog podrijetla kroz događaj `studio-action`. Poslužiteljsko iscrtavanje Next.js-a, prijava, stvarni API i Officeovo okruženje ostaju izvan tog pregleda. Izmjene u WEB-u postaju vidljive nakon nove izgradnje i uvoza artefakta.

CI gradi zaseban paket `studio-web-<SHA>` u obveznom poslu integrity usporedno s izgradnjom aplikacije. Za PR je to testni spoj, a za main stvarni spojeni commit. Za ručnu izgradnju na drugoj grani postoji workflow_dispatch. Pilot na /web124/index.html pokreće Moje zadatke sa zasebnim oglednim stanjima. version.json povezuje pilot s ostalim rutama.

U privatnom projektu za osvježenje iz provjerenog izdanja pokreni `node import-web.mjs <SHA> --github` pa provjeri i objavi privatnu verziju. Studio prikazuje zadnju uvezenu reviziju. Promjene iz inspektora služe za usporedbu i ne mijenjaju repozitorij.
