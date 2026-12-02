import { test, expect } from '@playwright/test';

const apiUrl = process.env.E2E_API_URL ?? 'http://localhost:8082/api';

test.describe('Clinic API availability @smoke', () => {
  test('anonymous landing appointment preflight is available', async ({ request }) => {
    const response = await request.fetch(`${apiUrl}/LandingPage/appointment`, { method: 'OPTIONS' });
    expect(response.status()).toBe(204);
  });

  test('appointment API is reachable without a server failure', async ({ request }) => {
    const response = await request.get(`${apiUrl}/Appointment`);
    expect(response.status()).toBeLessThan(500);
    expect([200, 401, 403]).toContain(response.status());
  });
});
