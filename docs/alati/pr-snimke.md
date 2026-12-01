# Snimke prije i poslije za PR (WEB-PR-SNIMKE)

Za PR koji dira sučelje: snimke samo onih ekrana koje grana dira, na `main` i na grani, složene na jednu stranicu s razlikom. Dio je alata `packages/app/e2e/viz` (`pnpm viz`), ne zamjenjuje usporedbu s prototipom.

## Pokretanje

```
gh workflow run viz-usporedba.yml --ref <grana> -f nacin=prije-poslije
```

Zadani `nacin` je `usporedba` (dosadašnji rad). Workflow nema `pull_request` okidač (`ci.yml` ostaje jedini na PR-u, `test/unit/ci-ok.test.js`), nije vrata i ne ulazi u `ci-ok`. Rezultat je artefakt `viz-prije-poslije` s `index.html`.

## Što se događa

1. `odaberi.ts` uzima `git diff --name-only origin/main...HEAD` i bira ekrane iz `e2e/a11y/screens.ts` (čista funkcija `zahvaceniEkrani` u `ekrani.ts`, testovi u `ekrani.test.ts`):
   - zajednički kod (`packages/ui`, `src/components`, `locales`, `packages/app/src/i18n`, `src/lib/i18n`, ljuska, `routes.ts`, `app/`) dira sve ekrane;
   - mapa u `src/host/<uloga>/<područje>/` dira ekrane svoje rute, a nepoznata mapa sve ekrane svoje uloge;
   - testovi, docs, e2e, workflowi i lažni poslužitelji ne dira nijedan ekran (tada nema snimki).
2. Gradi se grana i snima ("poslije"), zatim se `main` gradi u zasebnom worktreeju i snima postojeće ekrane s popisa ("prije"). Kada su svi odabrani ekrani novi, preskaču se izgradnja i snimanje `main`, a artefakt i dalje sadrži snimke s grane. Alat se u oba slučaja pokreće s grane.
3. Snima se na 390 i 1280 px, svijetla i tamna tema, scenarij `puno`, uz lažni poslužitelj kao u `pnpm viz`.
4. `slozi.ts` računa razliku (isti prag po kanalu kao `razlika.ts`) i slaže `index.html`: prije, poslije, razlika i postotak po ekranu, temi i širini.
5. Ekran kojeg `main` nema označen je „novi ekran”: nema snimke „prije”.

## Ručno

- Ručni odabir koristi puna imena iz `screens.ts`. JSON popis podržava imena sa zarezom, npr. `-f 'ekrani=["student: predaja, pregled","prijava"]'`. Za imena bez zareza radi i `-f ekrani="student: moji zadaci,prijava"`. Lokalno proslijedi isti popis kroz `VIZ_EKRANI` uz `odaberi.ts`.
- Lokalno (iz `packages/app`, aplikacija izgrađena i pokrenuta): `node e2e/viz/odaberi.ts`, zatim `VIZ_URL=<url> STRANA=poslije pnpm exec playwright test -c e2e/viz/playwright.prije-poslije.config.ts`, isto s `STRANA=prije` na izgradnji `main` ako barem jedan ekran postoji na `main`, pa `node e2e/viz/slozi.ts <grana>`.

## Granice

- Odabir je po mapama, ne po stvarnom uvozu: točno je za područja iz tablice `PODRUCJA` u `ekrani.ts`, a šire za ostalo. Nov ekran dobiva uže područje dodavanjem retka.
- Ekrani izvan popisa `screens.ts` (EXTRA u `pairs.ts`) nisu u odabiru.
- Nije vrata: nijedan prag ne ruši workflow.
