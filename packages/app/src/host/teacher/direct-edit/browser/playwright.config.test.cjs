const path = require('node:path');
const { defineConfig } = require('@playwright/test');
const command = 'node catalog/node_modules/vite/bin/vite.js --config packages/app/src/host/teacher/direct-edit/browser/vite.config.test.mjs --host 127.0.0.1 --port 5312 --strictPort';
module.exports = defineConfig({
  testDir: __dirname, testMatch: 'direct-edit.spec.cjs', workers: 1, timeout: 60000,
  use: { baseURL: 'http://127.0.0.1:5312', browserName: 'chromium' },
  webServer: { command, cwd: path.resolve(__dirname, '../../../../../../..'), url: 'http://127.0.0.1:5312/@vite/client', timeout: 120000, reuseExistingServer: !process.env.CI },
});
