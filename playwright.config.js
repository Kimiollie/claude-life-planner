// Tests run the app on the made-up demo person, so no Claude account is needed.
const { defineConfig } = require('@playwright/test');
const chrome = process.env.CHROME_PATH ? { launchOptions: { executablePath: process.env.CHROME_PATH } } : {};

module.exports = defineConfig({
  testDir: 'tests',
  timeout: 30_000,
  use: { baseURL: 'http://localhost:8000', viewport: { width: 1280, height: 900 }, ...chrome },
  webServer: { command: 'npx --yes http-server app -p 8000 -c-1 -s', port: 8000, reuseExistingServer: true },
  projects: [
    { name: 'app', testMatch: /app\.spec\.js/ },
    { name: 'screenshots', testMatch: /screenshots\.spec\.js/ },
  ],
});
