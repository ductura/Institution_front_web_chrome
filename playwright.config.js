import { defineConfig, devices } from '@playwright/test';

// e2e matrica (DAN-755, docs/plan/PLAN-MIGRACIJE.md §6 i §8 t. 16): isti scenariji u svakom stupcu.
// CI znači da je CI postavljen i neprazan (Playwrightova konvencija).
const ci = Boolean(process.env.CI);
// Pravi Chrome i Edge traže instalirane preglednike: CI ih instalira i tada su
// obvezni (nedostajući preglednik ruši posao). Lokalno ih uključuje
// DUCTURA_BRANDED=1; inače se ta dva projekta ne registriraju (nema preskakanja).
const branded = ci || process.env.DUCTURA_BRANDED === '1';

// Na pull requestu CI vrti tri motora preglednika: chromium, firefox i webkit
// (PM2-R13, plan M0.3: obvezna provjera na svakom PR-u). Pravi Chrome i Edge te
// mobilna i tablet emulacija ostaju na pushu na bazu i main te na noćnom
// rasporedu. Bez varijable matrica je cijela.
const PR_ENGINES = ['chromium', 'firefox', 'webkit'];
const prEngines = process.env.DUCTURA_PR_ENGINES === 'true';

const matrix = [
  { name: 'chromium', use: { ...devices['Desktop Chrome'] } },
  { name: 'chrome', branded: true, use: { ...devices['Desktop Chrome'], channel: 'chrome' } },
  { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
  { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  { name: 'mobile-pixel-7', use: { ...devices['Pixel 7'] } },
  { name: 'mobile-iphone-14', use: { ...devices['iPhone 14'] } },
  { name: 'tablet-ipad', use: { ...devices['iPad (gen 7)'] } },
  // Keep the branded projects near opposite ends of the four-way split.
  { name: 'edge', branded: true, use: { ...devices['Desktop Edge'], channel: 'msedge' } },
  { name: 'tablet-ipad-landscape', use: { ...devices['iPad (gen 7) landscape'] } },
];

// Every browser owns a separate in-memory API. Files within a project
// still use one worker. Keep the local server and screenshot runs serial.
const projects = matrix.filter(p => (branded || !p.branded) && (!prEngines || PR_ENGINES.includes(p.name)));
const parallel = ci && !process.env.DUCTURA_SNIMKE;
const address = port => `http://127.0.0.1:${port}`;
const servers = projects.map((_, index) => {
  const port = 15173 + index;
  return { command: 'node dev-server.mjs', env: { PORT: String(port) }, url: address(port), reuseExistingServer: false };
});

export default defineConfig({
  testDir: './e2e',
  // Sistem runs this server-contract suite with Vitest before starting the stack.
  // The VS model belongs to node --test (test:helpers). Importing it
  // during Playwright discovery used to run its eight Node cases again.
  testIgnore: ['**/e2e/contracts/canonical-server.test.ts', '**/e2e/vs-run/vs-run-model.test.mjs'],
  retries: ci ? 1 : 0,
  forbidOnly: ci,
  workers: parallel ? 3 : 1,
  fullyParallel: false,
  use: { baseURL: 'http://127.0.0.1:5173', trace: 'retain-on-failure' },
  webServer: parallel ? servers : { command: 'node dev-server.mjs', url: 'http://127.0.0.1:5173', reuseExistingServer: !ci },
  projects: projects.map(({name,use},index) => parallel
    ? {name, workers: 1, use: {...use, baseURL: servers[index].url}}
    : {name,use}),
});
