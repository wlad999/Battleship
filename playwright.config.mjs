import { defineConfig } from '@playwright/test';

// Browser tests: the built site and the real game server, on their own ports,
// so they do not touch a running "npm run dev". They use the Chrome that is
// already installed (GitHub's runners have it too).
const SITE_PORT = 3100;
const SERVER_PORT = 8090;

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  // One retry in CI: a slow runner should not fail the build
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `http://localhost:${SITE_PORT}`,
    channel: 'chrome',
    viewport: { width: 1280, height: 800 },
    launchOptions: { args: ['--mute-audio'] },
    trace: 'retain-on-failure',
  },
  webServer: [
    {
      command: 'node server/index.js',
      env: { PORT: String(SERVER_PORT), TELEGRAM_BOT_TOKEN: '' },
      url: `http://localhost:${SERVER_PORT}/health`,
    },
    {
      command: `npx next build && npx next start -p ${SITE_PORT}`,
      env: { NEXT_PUBLIC_WS_URL: `ws://localhost:${SERVER_PORT}` },
      url: `http://localhost:${SITE_PORT}`,
      timeout: 120_000,
    },
  ],
});
