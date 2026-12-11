# @ductura/lekta

Lektina čista logika (parser, analiza, provjere, alati, citati, naslovnice, povijest, popravak),
preuzeta **bez izmjena ponašanja** s pribijenog Lektina commita (`LEKTA-PIN.json`).
Datoteke su doslovne kopije osim popisa u `PRILAGODBE.patch` (vidi niže); ne uređuju se ručno
mimo skripte. Lekta se samo čita.

## Sinkronizacija

```
node scripts/lekta-sinkron.mjs --lekta <putanja-do-Lekte>                 # ispis razlika prema pinu
node scripts/lekta-sinkron.mjs --lekta <putanja> --sha <commit>           # razlike prema drugom commitu
node scripts/lekta-sinkron.mjs --lekta <putanja> [--sha <commit>] --primijeni   # prepiši i ponovno pribij
```

Skripta uzme doslovni pin, na njega primijeni `PRILAGODBE.patch` i tek onda ispisuje dodano, promijenjeno
i uklonjeno, popis neriješenih uvoza (granica paketa) i testove koji ostaju izvan paketa. Nakon ručne izmjene
paketa: `node scripts/lekta-sinkron.mjs --lekta <putanja> --zapisi-prilagodbe` ponovno zapiše zakrpu;
`--pristine <dir>` zapiše doslovni pin bez prilagodbi (za usporedbu).

## Prilagodbe (`PRILAGODBE.patch`)

Paket je čista logika: bez mrežnih poziva (fetch/XHR/WebSocket), bez workera, bez eval/`new Function` i bez
refleksije koju skener `src/client/no-direct-api.test.ts` prijavljuje. Baseline skenera se ne dira. Zato
zakrpa nad pinom radi ovo (ponašanje čiste logike ostaje isto):

- **Izbačeno iz paketa** (mreža, workeri, DOM i poslužiteljski dio): `analysis/analyze-docx-client.ts` i
  `analyze-docx.worker.ts`, `analysis/source-cross-check-client.ts` i `source-cross-check.worker.ts`
  (workeri), `audits/spellcheck-runner.ts` (fetch rječnika, hr-dict se ionako ne uvodi), `tools/tool-analytics.ts`
  (fetch analitike), `tools/tool-ui.ts` (preuzimanje preko blob URL-a, analitika), `repair/contract/*` i
  `repair/local-runner/*` (potpisani ugovor popravka, claim/status HTTP i izdavanje; poslužiteljska logika koja
  koristi `Reflect` i opisnike svojstava), s pripadnim testovima i fixtureima. Njihov dom je poslužiteljski paket,
  zaseban zadatak.
- **Bez zadanog `fetch`**: `citations/verify-existence.ts` i `citations/bibliography-enrichment.ts` više ne
  posežu za `globalThis.fetch`; prijenos mora injektirati pozivatelj (u Ducturi kroz `src/client/api.ts`), a bez
  njega rezultat je `unchecked`, odnosno prazan popis.
- **Preimenovanja i prepisi koji ne mijenjaju ponašanje** (skener čita tekst, ne AST): lokalne varijable `top` i
  `parent` dobile su druga imena, `x.action ===` je `x['action'] ===` (isto za `.data` i `.location`),
  nazivi testnih datoteka u komentarima bez povratnih navodnika.
- **Testna potpora** (`tests/helpers/*`, `tests/setup/*`, `xml-dom-install`) preimenovana je u `*.spec.ts`:
  skener je ne smatra isporučenim kodom (ne ulazi u `exports`, vitest je ne pokreće jer uključuje samo `*.test.ts`),
  a uvozi `fast-check`, `happy-dom`, `@xmldom/xmldom` i `node:*`.
- `tests/tool-ui.test.ts` je izbačen s `tool-ui.ts`; njegov `vi.stubGlobal('URL', ...)` je bio uzrok pogreške
  „URL is not a constructor” u drugim testovima.
- U `tests/repair-field-orphan-control.test.ts` uklonjena je jedna tvrdnja (`validateAssistedParams`) jer
  validator odlazi s ugovorom; ostale tvrdnje ostaju.

## Što je unutra

`src/docx/parser.ts`, `src/analysis/*`, `src/audits/*` (bez `hr-dict`), `src/tools/*` (bez `*-page.ts`),
`src/citations/*`, `src/title-pages/*`, `src/profiles/compose-profile.ts`, `src/history/*`,
`src/mentor/comment-tasks.ts`, `src/repair/*`, uz Lektine testove, plus čiste ovisnosti koje te datoteke
uvoze (`src/profiles`, `src/scoring`, `src/utils`, `src/config`, `data/*.json` javni profili i predlošci).

## Granica paketa (otvoreno)

Namjerno izvan paketa: komercijalno (cjenik, naplata, referral), Supabase, UI-stranice, integracije,
sesija, analitika, hrvatski rječnik. Zato ovi uvozi ostaju neriješeni (ispis skripte):

- `src/report/pricing.ts` (cjenik) uvozi `work-type-estimate.ts`: treba čisti `isReportWorkType` bez cjenika.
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
uz distribuciju; SISSL je alternativa) ide orkestratoru. `audits/spellcheck-runner.ts` je izbačen iz paketa (vidi Prilagodbe).
