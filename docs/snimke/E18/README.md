# E18: uvoz pa izvoz i usporedba s pravilima fakulteta

Stanje 31. 12. 2026.: web `claude/uvoz-izvoz`, Institution_server `f759080bb5e495d7dc4fd76c411d1096a47fe525`. Podaci su izmišljeni.

Obje skripte se pokreću iz mape Institution_servera:

```sh
pnpm exec tsx <web>/docs/snimke/E18/izvoz-uvoz.mjs
TSX_TSCONFIG_PATH=<web>/packages/app/tsconfig.json pnpm exec tsx <web>/docs/snimke/E18/usporedba.mjs
```

## Uvoz pa izvoz

Tekst i hrvatski znakovi prolaze bez gubitka (izgubljenih tekstova: 0). Oblikovanje ne prolazi cijelo:

- obostrano, središnje i desno poravnanje postaje lijevo, a uvlake 1 i 3 postaju 0;
- precrtavanje i eksponent se gube;
- naslovima se dodaje izvozni broj ispred upisanoga („1 1. Uvod“);
- naslovnica, naslov tablice i „Izvor:“ vraćaju se kao obični odlomci.

To je čitač DOCX-a u Institution_serveru (`import/docx/convert-v4.ts`), izvan ovog repozitorija.

## Pravila fakulteta (FPZG, politologija, završni; Lekta, provjereno 28. 6. 2026.)

| pravilo | traži | DOCX | LaTeX |
| --- | --- | --- | --- |
| font | Times New Roman | da | ne |
| veličina | 12 pt | da | da |
| prored | 1,5 | da | da |
| margine | 2,5 cm | da | da |
| A4 | da | da | da |
| obostrano poravnanje | da | ne | da |
| sadržaj | da | ne | da |
| brojevi stranica | da | da | da |

DOCX (a s njim i PDF, koji poslužitelj radi iz DOCX-a) radi Institution_server. LaTeX radi `packages/app/src/host/editor/stem/latex.ts`, koji ne postavlja font. PDF nije zasebno provjeren.

## Snimke novih prozora

`../UVOZ-IZVOZ/` (skripta `snimke.mjs`): 1440, 820 i 390, svijetla i tamna tema. Prozori su stvarne komponente u privremenom okruženju s lažnim editorom i API-jem, jer ih pregled dizajna ne može otvoriti. Provjereno: nema vodoravnog prelijevanja, a Tab daje vidljiv okvir fokusa.
