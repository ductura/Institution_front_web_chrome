# tekst-lint

Provjera tekstova sučelja na hrvatskom. Čita svaki `messages.hr.ts` pod `packages/` i `src/` (oko 240 datoteka) kao tekst, bez izvršavanja, i javlja nalaze u obliku `datoteka:redak · pravilo · tekst`.

```bash
pnpm tekst:lint              # pada (izlaz 1) samo na NOVE nalaze
pnpm tekst:lint -- --brojke  # broj nalaza po pravilu
pnpm tekst:lint -- --sve     # ispiše i postojeće nalaze
pnpm tekst:lint -- --osnovica  # ponovno zapiše osnovicu iz trenutnog stanja
```

## Pravila

| Pravilo | Što javlja |
| --- | --- |
| `engleski` | engleski ostatak u vrijednosti: Save, Cancel, Loading, Error, Submit, Delete, Edit, Close, Back, Next (cijela riječ, velikim početnim slovom), TODO, Lorem (bilo koja veličina slova) |
| `ravni-navodnici` | ravni navodnik `"` u vrijednosti umjesto „…” |
| `tri-tocke` | tri točke `...` umjesto jednog znaka `…` |
| `razmaci` | dvostruki razmak ili razmak prije `, . ; : ! ?` |
| `rjecnik:<izraz>→<kanonski>` | zabranjena inačica naziva iz `scripts/tekst-lint/rjecnik.json` |

Ključevi objekata, komentari i `import … from "…"` se ne provjeravaju. U predlošcima (`` `Korak ${n}` ``) izraz `${…}` je zamjenski znak, a literali unutar izraza čitaju se zasebno.

## Rječnik

`rjecnik.json` ima popis pojmova: `kanonski` naziv i `zabranjeno` (početci riječi, bez obzira na nastavak; ne razlikuje velika i mala slova). Dodaj izraz samo gdje je jasno da je to isti pojam. Mentor i nastavnik su dvije uloge, pa nisu u rječniku. Pazi na početke koji hvataju i ispravne oblike (npr. „zadac” hvata „zadaci”): u test dodaj slučaj.

## Osnovica

`postojece.json` je popis nalaza koji su postojali pri uvođenju. Zapis je `{ datoteka, pravilo, tekst, broj }`; redak se ne pamti, pa pomak redaka u datoteci ne stvara nove nalaze. Skripta pada samo kad nalaz nije u osnovici ili ga ima više nego u osnovici.

- Popravio si tekst iz osnovice: pokreni `pnpm tekst:lint -- --osnovica` i u PR uključi smanjenu osnovicu.
- Novi nalaz se ne prešućuje proširenjem osnovice; popravi tekst. Osnovica se širi samo namjerno, uz obrazloženje u PR-u.

## CI

Korak „Tekst-lint (Croatian interface texts)” je u jobu `ui`, dio `checks`, a pokreće se i kad se promijeni `scripts/tekst-lint/`. Test: `test/unit/tekst-lint.test.js` (`pnpm run test:helpers`).
