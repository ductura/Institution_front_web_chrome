const path = require('node:path');
const { defineConfig } = require('@playwright/test');
const command = 'node catalog/node_modules/vite/bin/vite.js --config src/components/editor/origin/browser/vite.config.test.mjs --host 127.0.0.1 --port 5311 --strictPort';
// Chromium only: the spec drives trusted IME and dictation input through the DevTools protocol.
module.exports = defineConfig({
  testDir: __dirname, testMatch: 'origin.spec.cjs', workers: 1, timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:5311', browserName: 'chromium' },
  webServer: { command, cwd: path.resolve(__dirname, '../../../../..'), url: 'http://127.0.0.1:5311/@vite/client', timeout: 120000, reuseExistingServer: !process.env.CI },
});
