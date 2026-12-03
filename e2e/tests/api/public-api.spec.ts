import { test, expect } from '@playwright/test';
import { localApiBaseUrl } from '../../fixtures/targets';

const apiUrl = localApiBaseUrl();

test.describe('Clinic API availability @smoke', () => {
  test('anonymous landing appointment preflight is available', async ({ request }) => {
    const origin = new URL(process.env.E2E_LANDING_URL ?? 'http://localhost:3001').origin;
    const response = await request.fetch(`${apiUrl}/LandingPage/appointment`, {
      method: 'OPTIONS',
      headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' },
    });
    expect(response.status()).toBe(204);
    expect(response.headers()['access-control-allow-origin']).toBe(origin);
  });

  test('appointment API is reachable without a server failure', async ({ request }) => {
    const response = await request.get(`${apiUrl}/Appointment`);
    expect(response.status()).toBeLessThan(500);
    expect([200, 401, 403]).toContain(response.status());
  });
});
