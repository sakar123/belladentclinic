import { test, expect, openAuthenticatedPortal } from '../fixtures/clinic-test';
import fs from 'node:fs';
import path from 'node:path';

const hasAuthState = fs.existsSync(path.resolve(__dirname, '../.auth/staff.json'));

test.describe('Recorded staff guide', () => {
  test('clinic portal overview', async ({ page }, testInfo) => {
    testInfo.skip(!hasAuthState, 'Run `npm run auth:capture` before recording portal walkthroughs.');
    await openAuthenticatedPortal(page, testInfo);
    await expect(page.getByRole('heading', { name: 'Welcome to BellaDent' })).toBeVisible();

    for (const section of ['Patients', 'Appointments', 'Billing', 'Reports']) {
      const link = page.getByRole('link', { name: section }).first();
      if (await link.isVisible()) {
        await link.click();
        await expect(page.getByRole('heading', { name: section, exact: true })).toBeVisible();
      }
    }
  });
});
