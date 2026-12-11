import { defineConfig } from '@playwright/test';
import * as testData from './test-data/testData.json';

export default defineConfig({
  testDir: './tests',
  timeout: 100000,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  workers: 1,
  reporter: 'html',
  use: {
    ignoreHTTPSErrors: true,
    trace: 'on',
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    // Basic auth popup credentials come from testData.json
    httpCredentials: {
      username: testData.basicAuthUser,
      password: testData.basicAuthPassword,
    },
  },

  projects: [
    {
      name: 'chromium',
      use: {
        channel: 'chrome', // use the installed Google Chrome (has real location support)
        viewport: null,
        launchOptions: {
          args: ['--start-maximized'],
        },
      },
    },
  ],
});
