import { test, expect, openAuthenticatedPortal } from '../../fixtures/clinic-test';
import { PortalPage } from '../../pages/portal.page';
import fs from 'node:fs';
import path from 'node:path';

const hasAuthState = fs.existsSync(path.resolve(__dirname, '../../.auth/staff.json'));

test.describe('Authenticated staff portal @smoke', () => {
  test.beforeEach(async ({ page }, testInfo) => {
    testInfo.skip(!hasAuthState, 'Run `npm run auth:capture` in e2e to authenticate portal scenarios.');
    await openAuthenticatedPortal(page, testInfo);
  });

  test('dashboard loads real clinic data without an application error', async ({ page }) => {
    await expect(page.getByRole('heading', { name: 'Welcome to BellaDent' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Patients' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Appointments' })).toBeVisible();
  });

  for (const section of [
    { path: '/patients', heading: 'Patients' },
    { path: '/appointments', heading: 'Appointments' },
    { path: '/notifications', heading: 'Notifications' },
    { path: '/billing', heading: 'Billing' },
    { path: '/reports', heading: 'Reports' },
    { path: '/settings', heading: 'Settings' },
  ]) {
    test(`${section.heading} workspace loads`, async ({ page }) => {
      await new PortalPage(page).openSection(section.path, section.heading);
    });
  }
});
