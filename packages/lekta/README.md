# @ductura/lekta

Lektina čista logika (parser, analiza, provjere, alati, citati, naslovnice, povijest, popravak),
preuzeta **bez izmjena ponašanja** s pribijenog Lektina commita (`LEKTA-PIN.json`).
Datoteke su doslovne kopije; ne uređuju se ručno. Lekta se samo čita.

## Sinkronizacija

```
node scripts/lekta-sinkron.mjs --lekta <putanja-do-Lekte>                 # ispis razlika prema pinu
node scripts/lekta-sinkron.mjs --lekta <putanja> --sha <commit>           # razlike prema drugom commitu
node scripts/lekta-sinkron.mjs --lekta <putanja> [--sha <commit>] --primijeni   # prepiši i ponovno pribij
```

Skripta ispisuje dodano, promijenjeno i uklonjeno, popis neriješenih uvoza (granica paketa) i testove
koji ostaju izvan paketa.

## Što je unutra

`src/docx/parser.ts`, `src/analysis/*`, `src/audits/*` (bez `hr-dict`), `src/tools/*` (bez `*-page.ts`),
`src/citations/*`, `src/title-pages/*`, `src/profiles/compose-profile.ts`, `src/history/*`,
`src/mentor/comment-tasks.ts`, `src/repair/*`, uz Lektine testove, plus čiste ovisnosti koje te datoteke
uvoze (`src/profiles`, `src/scoring`, `src/utils`, `src/config`, `data/*.json` javni profili i predlošci).

## Granica paketa (otvoreno)

Namjerno izvan paketa: komercijalno (cjenik, naplata, referral), Supabase, UI-stranice, integracije,
sesija, analitika, hrvatski rječnik. Zato ovi uvozi ostaju neriješeni (ispis skripte):

- `src/report/pricing.ts` (cjenik) uvozi `work-type-estimate.ts`: treba čisti `isReportWorkType` bez cjenika.
- `src/integration/katedra-capture.ts` uvozi `analyze-docx-client.ts` (Katedra, izvan opsega).
- `src/session/revision-storage.ts` uvozi `history/revision-snapshot.ts`.
- `data/sources/source-registry.json`, `data/verification/ledger.json` (tajni/draft podaci) uvozi `verification-registry.ts`.
- `src/ui/repair-panel.ts` (samo tipovi) uvozi `ui/repair-items.ts`.

Testovi koji trebaju stvarne (anonimizirane) studentske radove, Supabase, UI ili skripte nisu preneseni;
`.docx` fixtureri nisu preneseni (pravilo: nikad stvarni studentski radovi).

## Hrvatski rječnik (hr-dict): NE uvodi se

Datoteka `hr-dict/DICTIONARY-LICENSE.txt` u Lekti kaže doslovno:
„OpenOffice dictionary. Language: Croatian (hr HR). License: LGPL/SISSL license, 2003.
Author: delacko@linux.hr (Denis Lackovic).” Dakle LGPL ili SISSL (dvojna licenca), bez dodatnih uvjeta u datoteci.
Odluka o uvođenju (LGPL zahtijeva da izmjene rječnika ostanu pod LGPL-om i da se licenca/atribucija prilože
uz distribuciju; SISSL je alternativa) ide orkestratoru. `spellcheck-runner.ts` zato ostaje s neriješenim `?url` uvozima.
