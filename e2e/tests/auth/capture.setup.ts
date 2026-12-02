import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const authFile = path.resolve(__dirname, '../../.auth/staff.json');

test('capture a reusable local Auth0 staff session', async ({ page, context }) => {
  test.setTimeout(10 * 60_000);
  await fs.mkdir(path.dirname(authFile), { recursive: true });

  console.log('Complete Auth0 sign-in in the Chromium window. It closes after the dashboard loads.');
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome to BellaDent' })).toBeVisible({ timeout: 9 * 60_000 });
  await context.storageState({ path: authFile });
  console.log(`Saved reusable browser state to ${authFile}`);
});
