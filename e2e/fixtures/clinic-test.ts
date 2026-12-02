import { test as base, expect, type Page, type TestInfo } from '@playwright/test';

type BrowserDiagnostic = {
  kind: 'console' | 'pageerror' | 'client-response' | 'server-response';
  message: string;
};

export const test = base.extend<{ diagnostics: BrowserDiagnostic[] }>({
  diagnostics: async ({ page }, use, testInfo) => {
    const diagnostics: BrowserDiagnostic[] = [];

    page.on('console', (message) => {
      if (message.type() === 'error') {
        const location = message.location();
        diagnostics.push({ kind: 'console', message: `${message.text()}${location.url ? ` (${location.url}:${location.lineNumber ?? 0})` : ''}` });
      }
    });
    page.on('pageerror', (error) => {
      diagnostics.push({ kind: 'pageerror', message: error.message });
    });
    page.on('response', (response) => {
      if (response.status() >= 400) {
        diagnostics.push({
          kind: response.status() >= 500 ? 'server-response' : 'client-response',
          message: `${response.status()} ${response.request().method()} ${response.request().resourceType()} ${response.url()}`,
        });
      }
    });

    await use(diagnostics);

    if (diagnostics.length > 0) {
      await testInfo.attach('browser-diagnostics.json', {
        body: JSON.stringify(diagnostics, null, 2),
        contentType: 'application/json',
      });
    }

    if (process.env.E2E_STRICT_CONSOLE === 'true') {
      expect(diagnostics, 'Browser/server diagnostics should be empty').toEqual([]);
    }
  },
});

export { expect };

export async function openAuthenticatedPortal(page: Page, testInfo: TestInfo, route = '/') {
  const portalUrl = new URL(process.env.E2E_PORTAL_URL ?? 'http://localhost:3000');
  await page.goto(route);

  const authenticated = await Promise.race([
    page.getByRole('link', { name: 'BellaDent Portal' }).waitFor({ timeout: 15_000 }).then(() => true),
    page.waitForURL((url) => url.origin !== portalUrl.origin, { timeout: 15_000 }).then(() => false),
  ]).catch(() => page.url().startsWith(portalUrl.origin));

  testInfo.skip(
    !authenticated || !page.url().startsWith(portalUrl.origin),
    'Portal Auth0 state is missing or expired. Run `npm run auth:capture` in e2e first.',
  );
}
