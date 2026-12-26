import { randomUUID } from 'node:crypto';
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
    await page.locator('header summary').click();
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
    const calendar = page.getByRole('group', { name: 'Preferred date (Bikram Sambat)' });
    await expect(calendar.getByRole('combobox', { name: 'Day', exact: true })).toBeEnabled();
    await expect(calendar.getByRole('combobox', { name: 'Month', exact: true })).toBeVisible();
    await expect(calendar.getByRole('combobox', { name: 'Year', exact: true })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Preferred time' })).toBeVisible();
    await expect(booking.submitButton()).toBeEnabled();
    await expect(page.getByText('Reception will contact you to confirm.', { exact: false })).toBeVisible();
    expect(staffRequests, 'Opening the public booking form must avoid the staff appointments API').toEqual([]);

    await page.getByRole('button', { name: 'Switch to Nepali' }).click();
    await expect(page.getByRole('heading', { name: 'अपोइन्टमेन्टका लागि अनुरोध गर्नुहोस्' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'रोजेको मिति (विक्रम संवत्)' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'रोजेको समय' }).locator('option[value="10:00"]')).toHaveText('१०:००');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'अपोइन्टमेन्टका लागि अनुरोध गर्नुहोस्' })).toBeVisible();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ne');
  });

  test('Bikram Sambat New Year follows Kathmandu midnight and submits the correct date', async ({ page, baseURL }) => {
    const booking = new LandingBookingPage(page);
    await page.clock.setFixedTime(new Date('2026-04-13T18:14:59Z'));
    await booking.open();
    await expect(page.getByRole('combobox', { name: 'Year', exact: true })).toHaveValue('2082');

    await page.clock.setFixedTime(new Date('2026-04-13T18:15:00Z'));
    await page.reload();
    await expect(page.getByRole('combobox', { name: 'Year', exact: true })).toHaveValue('2083');
    await expect(page.getByRole('combobox', { name: 'Month', exact: true })).toHaveValue('0');

    const headers = {
      'access-control-allow-origin': new URL(baseURL ?? 'http://localhost:3001').origin,
      'access-control-allow-headers': 'content-type',
      'access-control-allow-methods': 'POST, OPTIONS',
    };
    await page.route('**/api/LandingPage/appointment', (route) => {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      return route.fulfill({ status: 201, headers, json: { appointmentId: 'calendar-fixture' } });
    });
    await booking.fill({
      fullName: 'Calendar Fixture',
      email: 'calendar-fixture@example.com',
      phone: '5550000031',
      gender: 'Other',
      date: { year: '2083', month: '0', day: '1' },
      time: '10:00',
    });
    const request = page.waitForRequest((request) =>
      request.method() === 'POST' && new URL(request.url()).pathname === '/api/LandingPage/appointment'
    );
    await booking.submitButton().click();
    expect((await request).postDataJSON()).toMatchObject({ date: '2026-04-14', time: '10:00' });
    await expect(page.getByRole('status').filter({ hasText: 'We received your request.' })).toBeVisible();
  });

  test('retries a saved request and hands reception one Pending appointment @write', async ({ page, request }) => {
    test.skip(process.env.E2E_ALLOW_WRITES !== 'true', 'Set E2E_ALLOW_WRITES=true to create local test data.');

    const apiUrl = localApiBaseUrl();
    const apiOrigin = new URL(apiUrl);
    expect(['localhost', '127.0.0.1', '[::1]']).toContain(apiOrigin.hostname);
    const readiness = await request.get(new URL('/health/e2e', apiOrigin).href, { maxRedirects: 0 });
    expect(readiness.status()).toBe(200);
    expect(await readiness.json()).toEqual({ environment: 'e2e' });

    const booking = new LandingBookingPage(page);
    const unique = randomUUID();
    const visitReason = 'Synthetic booking ' + unique;
    let savedId: string | undefined;
    await page.route('**/api/LandingPage/appointment', async (route) => {
      if (route.request().method() !== 'POST' || savedId) {
        await route.continue();
        return;
      }
      const [saved, parallelSubmission] = await Promise.all([route.fetch(), route.fetch()]);
      expect(saved.status()).toBe(201);
      expect(parallelSubmission.status()).toBe(201);
      savedId = (await saved.json()).appointmentId;
      expect(await parallelSubmission.json()).toMatchObject({ appointmentId: savedId });
      await route.abort('failed');
    });

    await booking.open();
    await booking.fill({
      fullName: 'Synthetic Booking Fixture',
      email: `e2e+${unique}@example.com`,
      phone: '5550100131',
      gender: 'Other',
      time: '10:00',
      message: visitReason,
    });

    await booking.submitButton().click();
    await expect(page.getByRole('alert').filter({ hasText: /please try again/i })).toBeVisible();
    expect(savedId).toMatch(/^[a-f0-9-]{36}$/i);

    const replay = page.waitForResponse(
      (response) => response.url().endsWith('/LandingPage/appointment') && response.request().method() === 'POST',
    );
    await booking.submitButton().click();
    const response = await replay;
    expect(response.status()).toBe(201);
    expect(await response.json()).toMatchObject({ appointmentId: savedId });
    await expect(page.getByRole('status').filter({ hasText: 'We received your request.' })).toBeVisible();

    const bookingPayload = response.request().postDataJSON();
    const clinicSettings = await request.get(apiUrl + '/clinic-settings');
    expect(clinicSettings.status()).toBe(200);
    expect(await clinicSettings.json()).toMatchObject({
      date_calendar: 'bikram-sambat',
      time_zone_id: 'Asia/Kathmandu',
    });
    const staffAppointment = await request.get(apiUrl + '/Appointment/' + savedId);
    expect(staffAppointment.status()).toBe(200);
    const appointment = await staffAppointment.json();
    const pending = await request.get(apiUrl + '/lookup/appointment-status/' + appointment.status_id);
    expect(pending.status()).toBe(200);
    expect(await pending.json()).toMatchObject({ name: 'Pending' });
    expect(appointment).toMatchObject({
      id: savedId,
      reason_for_visit: visitReason,
      appointment_start_time: `${bookingPayload.date}T04:15:00Z`,
    });
    const staffAppointments = await request.get(apiUrl + '/Appointment');
    expect(staffAppointments.status()).toBe(200);
    const matches = (await staffAppointments.json()).filter(
      (row: { reason_for_visit?: string }) => row.reason_for_visit === visitReason,
    );
    expect(matches).toHaveLength(1);
  });
});
