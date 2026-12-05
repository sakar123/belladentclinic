import AxeBuilder from '@axe-core/playwright';
import { test, expect } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

type Finding = {
  page: string;
  viewport: 'desktop' | 'mobile';
  severity: 'high' | 'medium' | 'low';
  rule: string;
  detail: string;
};

const landingUrl = process.env.E2E_PRODUCTION_LANDING_URL ?? 'https://belladentclinic.com';
const portalUrl = process.env.E2E_PRODUCTION_PORTAL_URL ?? 'https://portal.belladentclinic.com';
const apiUrl = new URL(process.env.E2E_PRODUCTION_API_URL ?? 'https://api.belladentclinic.com/api');
const apiPath = apiUrl.pathname.replace(/\/$/, '');
const reviewPath = `${apiPath.toLowerCase()}/landingpage/reviews`;
const artifactDirectory = path.resolve(__dirname, '../../artifacts');

const landingRoutes = ['/', '/about/', '/services/', '/contact/', '/book-appointment/'];
const readMethods = new Set(['GET', 'HEAD', 'OPTIONS']);

async function resultOrUndefined<T>(operation: Promise<T>) {
  return operation.catch(() => undefined);
}

test.describe('Production feedback loop', () => {
  test('critical production surfaces are reachable @production @availability', async ({ request }) => {
    const landingOrigin = new URL(landingUrl).origin;
    const failures: string[] = [];
    for (const route of landingRoutes) {
      const response = await resultOrUndefined(request.get(new URL(route, landingOrigin).href, { timeout: 5000 }));
      if (!response?.ok()) failures.push(`Landing route ${route}: HTTP ${response?.status() ?? 'unavailable'}`);
    }

    const portal = await resultOrUndefined(request.get(portalUrl, { maxRedirects: 0, timeout: 5000 }));
    const portalStatus = portal?.status() ?? 0;
    if (![200, 301, 302, 307, 308].includes(portalStatus)) {
      failures.push(`Portal entry: HTTP ${portalStatus || 'unavailable'}`);
    }

    const preflight = await resultOrUndefined(request.fetch(new URL(`${apiPath}/LandingPage/appointment`, apiUrl.origin).href, {
      method: 'OPTIONS',
      maxRedirects: 0,
      timeout: 5000,
      headers: {
        Origin: landingOrigin,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    }));
    if (preflight?.status() !== 204 || preflight.headers()['access-control-allow-origin'] !== landingOrigin) {
      failures.push(`Booking preflight must allow the landing origin: HTTP ${preflight?.status() ?? 'unavailable'}`);
    }
    expect(failures, 'Public availability checks').toEqual([]);
  });

  test('public experience meets usability and accessibility guardrails @production @ux', async ({ page }) => {
    test.setTimeout(150_000);
    const findings: Finding[] = [];
    const hardFailures: string[] = [];
    const runtimeErrors = new Map<string, number>();
    const recordError = (category: string) => runtimeErrors.set(category, (runtimeErrors.get(category) ?? 0) + 1);

    await page.route('**/*', (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const apiRequest = url.origin === apiUrl.origin && url.pathname.toLowerCase().startsWith(`${apiPath.toLowerCase()}/`);
      if (!readMethods.has(request.method()) || (apiRequest && url.pathname.toLowerCase() !== reviewPath)) {
        if (apiRequest) recordError('unexpected API request');
        return route.abort();
      }
      return route.continue();
    });
    page.on('console', (message) => {
      if (message.type() === 'error') recordError('console error');
    });
    page.on('pageerror', () => recordError('page error'));
    page.on('response', (response) => {
      if (response.status() >= 400) recordError(`HTTP ${response.status()} ${response.request().resourceType()}`);
    });
    page.on('requestfailed', (request) => {
      const url = new URL(request.url());
      if (url.origin === new URL(landingUrl).origin &&
          ['script', 'stylesheet', 'document'].includes(request.resourceType()) &&
          request.failure()?.errorText !== 'net::ERR_ABORTED') {
        recordError(`failed ${request.resourceType()} request`);
      }
    });

    for (const route of landingRoutes) {
      for (const viewport of [
        { name: 'desktop' as const, width: 1440, height: 1000 },
        { name: 'mobile' as const, width: 390, height: 844 },
      ]) {
        runtimeErrors.clear();
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        const pageUrl = new URL(route, landingUrl).toString();
        const response = await resultOrUndefined(page.goto(pageUrl, { waitUntil: 'domcontentloaded', timeout: 10_000 }));

        if (!response || response.status() >= 400) {
          hardFailures.push(`${route} (${viewport.name}) returned ${response?.status() ?? 'no response'}`);
          continue;
        }

        await resultOrUndefined(page.waitForLoadState('load', { timeout: 3000 }));
        try {
          await expect(page.getByRole('button', { name: 'Switch to Nepali' })).toBeEnabled({ timeout: 5000 });
        } catch {
          hardFailures.push(`${route} (${viewport.name}): landing controls did not become interactive.`);
        }

        const metrics = await page.evaluate(() => {
          const visible = (element: Element) => {
            const rect = (element as HTMLElement).getBoundingClientRect();
            const style = window.getComputedStyle(element);
            return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
          };

          const smallTargetCount = [...document.querySelectorAll('button, input, select, textarea, [role="button"], nav a')]
            .filter(visible)
            .filter((element) => {
              const { width, height } = element.getBoundingClientRect();
              return width < 24 || height < 24;
            }).length;

          return {
            hasTitle: Boolean(document.title.trim()),
            h1Count: document.querySelectorAll('h1').length,
            mainCount: document.querySelectorAll('main').length,
            horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
            smallTargetCount,
          };
        });

        if (!metrics.hasTitle) findings.push({ page: route, viewport: viewport.name, severity: 'high', rule: 'document-title', detail: 'Page has no descriptive browser title.' });
        if (metrics.h1Count !== 1) findings.push({ page: route, viewport: viewport.name, severity: 'medium', rule: 'single-page-heading', detail: `Expected one H1; found ${metrics.h1Count}.` });
        if (metrics.mainCount !== 1) findings.push({ page: route, viewport: viewport.name, severity: 'medium', rule: 'main-landmark', detail: `Expected one main landmark; found ${metrics.mainCount}.` });
        if (metrics.horizontalOverflow) hardFailures.push(`${route} has horizontal overflow at ${viewport.width}px.`);
        if (metrics.smallTargetCount > 0) findings.push({ page: route, viewport: viewport.name, severity: 'medium', rule: 'minimum-target-size', detail: `${metrics.smallTargetCount} controls are smaller than 24px in at least one dimension.` });

        try {
          const accessibility = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
            .analyze();

          for (const violation of accessibility.violations) {
            findings.push({
              page: route,
              viewport: viewport.name,
              severity: violation.impact === 'critical' || violation.impact === 'serious' ? 'high' : violation.impact === 'moderate' ? 'medium' : 'low',
              rule: `axe:${violation.id}`,
              detail: `${violation.help} (${violation.nodes.length} occurrence${violation.nodes.length === 1 ? '' : 's'}).`,
            });
          }
        } catch {
          hardFailures.push(`Accessibility scan failed on ${route} (${viewport.name}).`);
        }
        for (const [category, count] of runtimeErrors) {
          hardFailures.push(`${route} (${viewport.name}): ${category} (${count})`);
        }
      }
    }

    const deduplicated = [...new Map(findings.map((finding) => [`${finding.page}|${finding.viewport}|${finding.rule}|${finding.detail}`, finding])).values()];
    await fs.mkdir(artifactDirectory, { recursive: true });
    await fs.writeFile(path.join(artifactDirectory, 'ux-findings.json'), JSON.stringify({
      findings: deduplicated,
      browserFailures: hardFailures,
    }, null, 2));

    expect(hardFailures, 'Production usability guardrails should have no hard failures').toEqual([]);
  });
});
