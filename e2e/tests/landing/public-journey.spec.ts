import { test, expect } from '../../fixtures/clinic-test';
import { LandingBookingPage } from '../../pages/landing-booking.page';
import { localApiBaseUrl } from '../../fixtures/targets';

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

  test('visitor can submit a real appointment request @write', async ({ page, request }) => {
    test.skip(process.env.E2E_ALLOW_WRITES !== 'true', 'Set E2E_ALLOW_WRITES=true to create local test data.');

    const apiUrl = localApiBaseUrl();
    const apiOrigin = new URL(apiUrl);
    expect(['localhost', '127.0.0.1', '[::1]']).toContain(apiOrigin.hostname);
    const readiness = await request.get(new URL('/health/e2e', apiOrigin).href, { maxRedirects: 0 });
    expect(readiness.status()).toBe(200);
    expect(await readiness.json()).toEqual({ environment: 'e2e' });

    const booking = new LandingBookingPage(page);
    const future = new Date();
    future.setDate(future.getDate() + 7);
    const date = future.toISOString().slice(0, 10);
    const unique = Date.now();
    const visitReason = 'Synthetic booking ' + unique;

    await booking.open();
    await booking.fill({
      fullName: `E2E Patient ${unique}`,
      email: `e2e+${unique}@example.com`,
      phone: `555${String(unique).slice(-7)}`,
      gender: 'Other',
      date,
      time: '10:00',
      message: visitReason,
    });

    const appointmentResponse = page.waitForResponse(
      (response) => response.url().includes('/LandingPage/appointment') && response.request().method() === 'POST',
    );
    await booking.submitButton().click();
    const bookingResponse = await appointmentResponse;
    expect(bookingResponse.status()).toBe(201);
    const { appointmentId } = await bookingResponse.json();
    expect(appointmentId).toMatch(/^[a-f0-9-]{36}$/i);
    const staffAppointment = await request.get(apiUrl + '/Appointment/' + appointmentId);
    expect(staffAppointment.status()).toBe(200);
    expect(await staffAppointment.json()).toMatchObject({ id: appointmentId, reason_for_visit: visitReason });
  });
});
