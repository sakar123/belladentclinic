import { defineConfig, devices } from '@playwright/test';
import dotenv from 'dotenv';
import fs from 'node:fs';
import path from 'node:path';
import { localApiBaseUrl } from './fixtures/targets';

dotenv.config({ path: path.resolve(__dirname, '.env'), quiet: true });

const portalUrl = process.env.E2E_PORTAL_URL ?? 'http://localhost:3000';
const landingUrl = process.env.E2E_LANDING_URL ?? 'http://localhost:3001';
const productionLanding = {
  baseURL: process.env.E2E_PRODUCTION_LANDING_URL ?? 'https://belladentclinic.com',
  serviceWorkers: 'block',
  trace: 'off',
  screenshot: 'off',
  video: 'off',
} as const;
const apiUrl = localApiBaseUrl();
const artifactDir = process.env.E2E_ARTIFACT_DIR ?? 'artifacts';
const landingPort = new URL(landingUrl).port || '3001';
const authFile = path.resolve(__dirname, '.auth/staff.json');
const startApps = process.env.E2E_START_APPS !== 'false';
const startPortal = startApps && process.env.E2E_START_PORTAL !== 'false';
const startLanding = startApps && process.env.E2E_START_LANDING !== 'false';
const video = (process.env.E2E_VIDEO ?? 'retain-on-failure') as
  | 'off'
  | 'on'
  | 'retain-on-failure'
  | 'on-first-retry';

export default defineConfig({
  testDir: './tests',
  outputDir: path.join(artifactDir, 'test-results'),
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 2 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: path.join(artifactDir, 'playwright-report'), open: 'never' }],
    ['junit', { outputFile: path.join(artifactDir, 'results.xml') }],
  ],
  webServer: startApps
    ? [
        ...(startPortal ? [
        {
          command: 'npm run dev',
          env: { NEXT_PUBLIC_API_BASE_URL: apiUrl },
          cwd: path.resolve(__dirname, '../clinic-portal'),
          url: portalUrl,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          stdout: 'pipe' as const,
          stderr: 'pipe' as const,
        },
        ] : []),
        ...(startLanding ? [
        {
          command: 'npm run dev -- --port ' + landingPort,
          env: { NEXT_PUBLIC_API_BASE_URL: new URL(apiUrl).origin },
          cwd: path.resolve(__dirname, '../clinic-landingpage'),
          url: landingUrl,
          reuseExistingServer: !process.env.CI,
          timeout: 120_000,
          stdout: 'pipe' as const,
          stderr: 'pipe' as const,
        },
        ] : []),
      ]
    : undefined,
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video,
    locale: 'en-US',
    timezoneId: 'America/Chicago',
  },
  projects: [
    {
      name: 'auth-capture',
      testMatch: /tests\/auth\/capture\.setup\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: portalUrl, video: 'off', trace: 'off' },
    },
    {
      name: 'api',
      testMatch: /tests\/api\/.*\.spec\.ts/,
    },
    {
      name: 'landing-chromium',
      testMatch: [/tests\/landing\/.*\.spec\.ts/, /tests\/public\/.*\.spec\.ts/],
      use: { ...devices['Desktop Chrome'], baseURL: landingUrl },
    },
    {
      name: 'landing-webkit',
      testMatch: /tests\/public\/.*\.spec\.ts/,
      use: { ...devices['iPhone 13'], baseURL: landingUrl },
    },
    {
      name: 'portal-chromium',
      testMatch: /tests\/portal\/.*\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: portalUrl,
        storageState: fs.existsSync(authFile) ? authFile : undefined,
      },
    },
    {
      name: 'walkthroughs',
      testDir: './walkthroughs',
      testMatch: /walkthroughs\/.*\.spec\.ts/,
      use: {
        ...devices['Desktop Chrome'],
        baseURL: portalUrl,
        storageState: fs.existsSync(authFile) ? authFile : undefined,
        video: 'on',
        launchOptions: { slowMo: Number(process.env.E2E_WALKTHROUGH_DELAY_MS ?? 900) },
      },
    },
    {
      name: 'production-chromium',
      testMatch: [/tests\/production\/.*\.spec\.ts/, /tests\/public\/.*\.spec\.ts/],
      use: { ...devices['Desktop Chrome'], ...productionLanding },
    },
    {
      name: 'production-webkit',
      testMatch: /tests\/public\/.*\.spec\.ts/,
      use: { ...devices['iPhone 13'], ...productionLanding },
    },
  ],
});
