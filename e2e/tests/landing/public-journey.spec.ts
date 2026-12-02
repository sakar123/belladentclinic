import { test, expect } from '../../fixtures/clinic-test';
import { LandingBookingPage } from '../../pages/landing-booking.page';

test.describe('Landing site @smoke', () => {
  test('visitor can reach the booking journey', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('body')).toContainText(/BellaDent/i);
    await page.locator('a[href="/book-appointment/"]').first().click();
    await expect(page).toHaveURL(/\/book-appointment\/?$/);
    await expect(page.getByRole('heading', { name: /book an appointment/i })).toBeVisible();
  });

  test('booking form exposes the required patient and visit fields', async ({ page }) => {
    const booking = new LandingBookingPage(page);
    await booking.open();

    await expect(page.locator('input[name="fullName"]')).toHaveAttribute('required', '');
    await expect(page.locator('input[name="email"]')).toHaveAttribute('type', 'email');
    await expect(page.locator('input[name="phone"]')).toHaveAttribute('required', '');
    await expect(page.locator('select[name="gender"]')).toBeVisible();
    await expect(page.locator('input[name="date"]')).toHaveAttribute('type', 'date');
    await expect(page.locator('select[name="time"]')).toBeVisible();
    await expect(booking.submitButton()).toBeEnabled();
  });

  test('visitor can submit a real appointment request @write', async ({ page }) => {
    test.skip(process.env.E2E_ALLOW_WRITES !== 'true', 'Set E2E_ALLOW_WRITES=true to create local test data.');

    const booking = new LandingBookingPage(page);
    const future = new Date();
    future.setDate(future.getDate() + 7);
    const date = future.toISOString().slice(0, 10);
    const unique = Date.now();

    await booking.open();
    await booking.fill({
      fullName: `E2E Patient ${unique}`,
      email: `e2e+${unique}@example.com`,
      phone: `555${String(unique).slice(-7)}`,
      gender: 'Other',
      date,
      time: '10:00',
      message: 'Created by the local Playwright end-to-end harness.',
    });

    const appointmentResponse = page.waitForResponse(
      (response) => response.url().includes('/LandingPage/appointment') && response.request().method() === 'POST',
    );
    await booking.submitButton().click();
    expect((await appointmentResponse).status()).toBe(201);
  });
});
