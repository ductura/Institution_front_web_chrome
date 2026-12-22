# Dokaz dizajna (WEB-DIZAJN-DOKAZ)

Obvezni dokaz uz SPREMAN za PR koji dira sučelje: `scripts/dizajn-dokaz.cjs`. Čisti Node (bez bash dijelova), pa radi i iz PowerShella.

## Pokretanje

Aplikacija mora raditi (`pnpm dev`, port 5173). Zatim iz korijena repoa:

```
node scripts/dizajn-dokaz.cjs
node scripts/dizajn-dokaz.cjs --ekrani /student/moji-zadaci,/nastavnik/kalendar --teme dark,light --izlaz test-results/dizajn-dokaz
node scripts/dizajn-dokaz.cjs --mobilni dodir --ekrani /student/moji-zadaci --teme dark,light --izlaz test-results/dizajn-dokaz-dodir
```

Ili `pnpm dizajn:dokaz`. Argumenti: `--url` (zadano `http://127.0.0.1:5173`), `--izlaz`, `--ekrani` (putovi pod `/aplikacija`, zarezom odvojeni), `--teme` (`dark`, `light`; zadano `dark`), `--mobilni` (`sirina` ili `dodir`; zadano `sirina`).

## Što radi

- Zadani način snima svaki ekran na 1440, 1250, 1050 i 400 CSS px (cijela stranica, PNG).
- Način `--mobilni dodir` zadržava tri stolna konteksta; na 400 × 844 i 320 × 740 CSS px emulira mobilni dodir u Chromiumu (DPR 2). Mobilne datoteke imaju sufiks `-dodir.png`, pa ne prepisuju zadane snimke širine. Usporedba prije/poslije traži isti način. To nije dokaz Safari/WebKit ponašanja ili fizičkog iPhonea.
- Zadani ekrani pokrivaju oba okvira ljuske: `side` (`/student/moji-zadaci`) i `none` (`/prijava`). Okvir svakog ekrana čita se iz `packages/app/src/host/ljuska-po-ekranu.ts` i ide u sažetak. Za izmjenu okvira zadaj ekrane te ljuske.
- Na svakoj snimci pokreće axe (WCAG 2.0, 2.1 i 2.2, A i AA); critical i serious nalazi ruše provjeru.
- API se oponaša u pregledniku s izmišljenim podacima (sesija prema ulozi puta, ostalo 404), pa nijedan zahtjev ne ide na stvarni poslužitelj.

## Izlaz

Jedan redak, npr. `DIZAJN-DOKAZ OK snimke=8 axe=0 okviri=side+none pogreske=0 izlaz=test-results/dizajn-dokaz`. Nalazi i pogreške idu u stderr, jedan redak po nalazu. Izlazni kod: 0 u redu, 1 axe nalaz ili neuspjela snimka, 2 pogrešna upotreba. Redak se lijepi u opis PR-a.

Ako verzija Playwrighta ne odgovara instaliranom pregledniku, postavi `DIZAJN_DOKAZ_CHROME` na putanju do Chromea.

## Granice

Nije vrata ni usporedba s prototipom (za to `pnpm viz` i `docs/alati/pr-snimke.md`); ne ulazi u `ci-ok`.
