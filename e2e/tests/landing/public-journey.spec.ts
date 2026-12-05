import { test, expect } from '../../fixtures/clinic-test';
import { LandingBookingPage } from '../../pages/landing-booking.page';
import { localApiBaseUrl } from '../../fixtures/targets';

test.describe('Landing site @smoke', () => {
  test('About and Contact lead to booking and clinic directions on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const brokenAssets: number[] = [];
    page.on('response', (response) => {
      if (['image', 'media'].includes(response.request().resourceType()) && response.status() >= 400) {
        brokenAssets.push(response.status());
      }
    });

    await page.goto('/');
    await page.getByRole('button', { name: 'Toggle menu' }).click();
    await page.getByRole('navigation').getByRole('link', { name: 'About Us' }).click();
    await expect(page).toHaveTitle(/About BellaDent/);
    await expect(page.getByRole('main')).toHaveCount(1);
    await page.getByRole('link', { name: 'Book a dental consultation at BellaDent' }).click();
    await expect(page.getByRole('heading', { name: 'Request an appointment' })).toBeVisible();
    expect(brokenAssets).toEqual([]);

    await page.goto('/contact/');
    await expect(page.getByRole('main').getByRole('link', { name: 'Get Directions' })).toHaveAttribute('href', '/get-directions/');
  });

  test('visitor can reach the booking journey', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('body')).toContainText(/BellaDent/i);
    await page.locator('a[href="/book-appointment/"]').first().click();
    await expect(page).toHaveURL(/\/book-appointment\/?$/);
    await expect(page.getByRole('heading', { name: 'Request an appointment' })).toBeVisible();
  });

  test('booking form labels its preferred time and uses public endpoints', async ({ page }) => {
    const staffRequests: string[] = [];
    page.on('request', (request) => {
      if (/\/api\/appointment(?:\/|$)/i.test(new URL(request.url()).pathname)) {
        staffRequests.push(request.method());
      }
    });

    const booking = new LandingBookingPage(page);
    await booking.open();

    await expect(page.getByLabel('Full name', { exact: false })).toHaveAttribute('required', '');
    await expect(page.getByLabel('Email address', { exact: false })).toHaveAttribute('type', 'email');
    await expect(page.getByLabel('Phone number', { exact: false })).toHaveAttribute('required', '');
    await expect(page.getByRole('combobox', { name: 'Gender' })).toBeVisible();
    await expect(page.getByLabel('Preferred date')).toHaveAttribute('type', 'date');
    await expect(page.getByRole('combobox', { name: 'Preferred time' })).toBeVisible();
    await expect(booking.submitButton()).toBeEnabled();
    await expect(page.getByText('Reception will contact you to confirm.', { exact: false })).toBeVisible();
    expect(staffRequests, 'Opening the public booking form must avoid the staff appointments API').toEqual([]);

    await page.getByRole('button', { name: 'Switch to Nepali' }).click();
    await expect(page.getByRole('heading', { name: 'अपोइन्टमेन्टका लागि अनुरोध गर्नुहोस्' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'रोजेको समय' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: 'अपोइन्टमेन्टका लागि अनुरोध गर्नुहोस्' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ne');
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
    await expect(page.getByRole('status').filter({ hasText: 'We received your request.' })).toBeVisible();
    const { appointmentId } = await bookingResponse.json();
    expect(appointmentId).toMatch(/^[a-f0-9-]{36}$/i);
    const staffAppointment = await request.get(apiUrl + '/Appointment/' + appointmentId);
    expect(staffAppointment.status()).toBe(200);
    expect(await staffAppointment.json()).toMatchObject({ id: appointmentId, reason_for_visit: visitReason });
  });
});
