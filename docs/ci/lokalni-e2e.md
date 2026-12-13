# Lokalni e2e bez nove gradnje (E2E_SKIP_BUILD)

`packages/app/playwright.config.ts` lokalno prije svakog pokretanja gradi aplikaciju (`pnpm run build`, oko 10 minuta). Ako je gradnja već gotova i aktualna, preskoči je:

```
cd packages/app
E2E_SKIP_BUILD=1 pnpm exec playwright test <specovi>
```

- `scripts/e2e-povezano.mjs` sam gradi aplikaciju i ne čita varijablu; za preskakanje gradnje Playwright pokreni izravno iz `packages/app`.
- Radi samo lokalno. U CI-ju (`CI` postavljen) varijabla se ne čita: korak Build gradi, a e2e samo pokreće `next start`; ponašanje i istek od 60 s ostaju isti.
- Gradnja mora postojati (`packages/app/.next`) i biti iz trenutnog koda. Nakon izmjene koda aplikacije pokreni bez varijable (ili `pnpm run build`), inače e2e testira staru gradnju.
- Poslužitelj je već pokrenut na portu 5191: `reuseExistingServer` ga koristi i bez varijable.
