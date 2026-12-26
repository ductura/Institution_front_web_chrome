# ductura/Institution_front_web_chrome: pravila za AI agente

Ovaj dokument je tanki adapter. Ne uvodi nova pravila: pravila rada su [pravila Ducture](https://github.com/ductura/.github/blob/main/docs/pravila/CLAUDE.md), a ovdje je samo ono što vrijedi za ovaj repozitorij i putanje (tablica niže). U sukobu vrijede pravila Ducture, a ovaj se dokument ispravlja.

## Izvori pravila

| Što | Izvor |
| --- | --- |
| Tvrda pravila, zabrane, put zadatka, kanal, modeli | [docs/pravila/CLAUDE.md](https://github.com/ductura/.github/blob/main/docs/pravila/CLAUDE.md) |
| Spajanje: što je kritično i tko pregledava | [docs/pravila/CLAUDE.md](https://github.com/ductura/.github/blob/main/docs/pravila/CLAUDE.md) §4: zelen `ci-ok` na točnom headu, a za kritično i neovisno ODOBRENO; zaseban QA se ne traži |
| Uloge | [docs/pravila/uloge/](https://github.com/ductura/.github/tree/main/docs/pravila/uloge); čitaj samo svoju |
| Rječnik zabranjenih izraza i pravila koja proizvod nikad ne krši | Ductus [docs/PRODUCT.md](https://github.com/danielrisavi77-create/Ductus/blob/main/docs/PRODUCT.md) §5; vrijedi i ovdje |
| Predaja posla i nova sesija | [docs/pravila/CLAUDE.md](https://github.com/ductura/.github/blob/main/docs/pravila/CLAUDE.md) §12; PREDAJA ide na [Ductus#2083](https://github.com/danielrisavi77-create/Ductus/issues/2083) |
| Vizualni smjer „papir i grafit” | Ductus [docs/design/DESIGN-SYSTEM.md](https://github.com/danielrisavi77-create/Ductus/blob/main/docs/design/DESIGN-SYSTEM.md) |

Zadatak (identitet, prioritet, nositelj, status) je u Linearu (`DAN-xxx`); posao dodjeljuje orkestrator (`claude:b:orchestrator`).

## Tvrda pravila (preslika)

Izvor: [docs/pravila/CLAUDE.md](https://github.com/ductura/.github/blob/main/docs/pravila/CLAUDE.md) i Ductus [docs/PRODUCT.md](https://github.com/danielrisavi77-create/Ductus/blob/main/docs/PRODUCT.md) §3.

- Prijava studenata isključivo AAI@EduHr (D-09). Nikad ne dodaj drugi način prijave, ni privremeno, osim lažnog OIDC pružatelja koji radi samo lokalno i u CI-ju.
- Pravila iz Ductus `docs/PRODUCT.md` §5 nikad se ne krše. Riječi iz rječnika zabranjenih izraza ne smiju se pojaviti u sučelju.
- Ništa se ne gradi na odluci sa statusom PRIJEDLOG ako bi promjena te odluke bila skupa. U tom slučaju stani i dodaj pitanje u Owner queue.
- Jedan korak (zadatak) po PR-u. Najviše oko 400 promijenjenih redaka koda; veći PR treba obrazloženje u opisu.
- Testovi moraju biti zeleni prije svakog commita. Nikad ne briši, ne preskači i ne stavljaj u karantenu test bez jednakovrijedne zamjene.
- Front podatke dobiva samo kroz `/api/v1` (klijent `src/client/api.ts`); klijent nikad ne piše izravno u tablice evidencije, predaje ni revizijskog traga.
- Nikad ne koristi stvarne studentske radove ni osobne podatke u testovima i fixtureima.
- Tajne nikad u repou. Migracije se ne primjenjuju na produkciju iz agenta.
- `git add <putanje>`, nikad `git add -A`. Konvencionalni prefiksi: `feat:`, `fix:`, `test:`, `docs:`, `chore:`.

## Putanje: Ductus → ovdje

| U Ductusu | U ductura/Institution_front_web_chrome |
| --- | --- |
| `src/i18n/` i tekstovi sučelja | `locales/` |
| skener zabranjenih izraza | `scripts/forbidden-terms/` ([README](scripts/forbidden-terms/README.md)) |
| `infra/fake-oidc/` | nije u ovom repou; lažni OIDC dolazi s lokalnim stogom Institution_servera |
| komponente sučelja | `packages/ui` (`@ductura/ui`), prikazane u `catalog/` |
| editor | `packages/editor-core`, `src/components/editor/` |
| e2e | `e2e/` (Playwright) |
| `pnpm orch:overlap`, `pnpm orch:preflight` | ne postoje u ovom repou; u izvještaju napiši da su preskočeni |

## Jezik

Tekst sučelja na hrvatskom. Kod, identifikatori i commit poruke na engleskom. Dokumenti u `docs/` na hrvatskom.
