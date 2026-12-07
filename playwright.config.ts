// SPDX-License-Identifier: Apache-2.0
// Copyright 2026 HouHackathon-CHP
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests', testMatch: '**/*.spec.ts', timeout: 60_000, workers: 1,
  use: { baseURL: process.env.E2E_URL || 'http://localhost:18300',
    launchOptions: process.env.E2E_CHROME_PATH ? { executablePath: process.env.E2E_CHROME_PATH } : {},
    screenshot: 'only-on-failure', trace: 'retain-on-failure' },
});
