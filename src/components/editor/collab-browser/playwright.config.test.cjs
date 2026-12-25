const path = require('node:path');
const { defineConfig } = require('@playwright/test');
const command = 'node catalog/node_modules/vite/bin/vite.js --config src/components/editor/collab-browser/vite.config.test.mjs --host 127.0.0.1 --port 5317 --strictPort';
// Chromium only: its own IndexedDB, over tabs closed at once and an upgrade of the database (plan IP-5, attacks 1 to 3, 5, 10, 12).
module.exports = defineConfig({
  testDir: __dirname, testMatch: 'collab.spec.cjs', workers: 1, timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:5317', browserName: 'chromium' },
  webServer: { command, cwd: path.resolve(__dirname, '../../../..'), url: 'http://127.0.0.1:5317/@vite/client', timeout: 120000, reuseExistingServer: !process.env.CI },
});
