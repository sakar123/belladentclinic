import AxeBuilder from '@axe-core/playwright';
import fs from 'node:fs/promises';
import path from 'node:path';
import { test, expect } from '../../fixtures/clinic-test';

type Finding = {
  page: string;
  viewport: 'desktop' | 'mobile';
  severity: 'high' | 'medium' | 'low';
  rule: string;
  detail: string;
};

const landingUrl = process.env.E2E_PRODUCTION_LANDING_URL ?? 'https://belladentclinic.com';
const portalUrl = process.env.E2E_PRODUCTION_PORTAL_URL ?? 'https://portal.belladentclinic.com';
const apiUrl = process.env.E2E_PRODUCTION_API_URL ?? 'https://api.belladentclinic.com/api';
const artifactDirectory = path.resolve(__dirname, '../../artifacts');

const landingRoutes = ['/', '/about/', '/services/', '/contact/', '/book-appointment/'];

test.describe('Production feedback loop', () => {
  test('critical production surfaces are reachable @production @availability', async ({ request }) => {
    for (const route of landingRoutes) {
      const response = await request.get(new URL(route, landingUrl).toString());
      expect(response.status(), `${route} should be reachable`).toBeLessThan(400);
    }

    const portalResponse = await request.get(portalUrl, { maxRedirects: 0 });
    expect([200, 301, 302, 307, 308]).toContain(portalResponse.status());

    const preflight = await request.fetch(`${apiUrl}/LandingPage/appointment`, { method: 'OPTIONS' });
    expect(preflight.status()).toBe(204);

    const protectedApi = await request.get(`${apiUrl}/Appointment`);
    expect([200, 401, 403]).toContain(protectedApi.status());
  });

  test('public experience meets usability and accessibility guardrails @production @ux', async ({ page, diagnostics }) => {
    const findings: Finding[] = [];
    const hardFailures: string[] = [];
    void diagnostics;

    for (const route of landingRoutes) {
      for (const viewport of [
        { name: 'desktop' as const, width: 1440, height: 1000 },
        { name: 'mobile' as const, width: 390, height: 844 },
      ]) {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        const pageUrl = new URL(route, landingUrl).toString();
        const response = await page.goto(pageUrl, { waitUntil: 'domcontentloaded' });

        if (!response || response.status() >= 400) {
          hardFailures.push(`${pageUrl} returned ${response?.status() ?? 'no response'}`);
          continue;
        }

        await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined);

        const metrics = await page.evaluate(() => {
          const visible = (element: Element) => {
            const rect = (element as HTMLElement).getBoundingClientRect();
            const style = window.getComputedStyle(element);
            return rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
          };

          const smallTargets = [...document.querySelectorAll('button, input, select, textarea, [role="button"], nav a')]
            .filter(visible)
            .map((element) => {
              const rect = (element as HTMLElement).getBoundingClientRect();
              return { label: element.getAttribute('aria-label') || element.textContent?.trim().slice(0, 60) || element.tagName, width: Math.round(rect.width), height: Math.round(rect.height) };
            })
            .filter((target) => target.width < 24 || target.height < 24)
            .slice(0, 12);

          return {
            title: document.title.trim(),
            h1Count: document.querySelectorAll('h1').length,
            mainCount: document.querySelectorAll('main').length,
            horizontalOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 2,
            smallTargets,
          };
        });

        if (!metrics.title) findings.push({ page: route, viewport: viewport.name, severity: 'high', rule: 'document-title', detail: 'Page has no descriptive browser title.' });
        if (metrics.h1Count !== 1) findings.push({ page: route, viewport: viewport.name, severity: 'medium', rule: 'single-page-heading', detail: `Expected one H1; found ${metrics.h1Count}.` });
        if (metrics.mainCount !== 1) findings.push({ page: route, viewport: viewport.name, severity: 'medium', rule: 'main-landmark', detail: `Expected one main landmark; found ${metrics.mainCount}.` });
        if (metrics.horizontalOverflow) hardFailures.push(`${route} has horizontal overflow at ${viewport.width}px.`);
        if (metrics.smallTargets.length > 0) findings.push({ page: route, viewport: viewport.name, severity: 'medium', rule: 'minimum-target-size', detail: `${metrics.smallTargets.length} sampled controls are smaller than 24px: ${metrics.smallTargets.map((target) => `${target.label} (${target.width}x${target.height})`).join(', ')}` });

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
        } catch (error) {
          hardFailures.push(`Accessibility scan failed on ${route} (${viewport.name}): ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    }

    const deduplicated = [...new Map(findings.map((finding) => [`${finding.page}|${finding.viewport}|${finding.rule}|${finding.detail}`, finding])).values()];
    await fs.mkdir(artifactDirectory, { recursive: true });
    await fs.writeFile(path.join(artifactDirectory, 'ux-findings.json'), JSON.stringify({ generatedAt: new Date().toISOString(), targets: { landingUrl, portalUrl, apiUrl }, findings: deduplicated }, null, 2));
    await test.info().attach('ux-findings.json', { body: JSON.stringify(deduplicated, null, 2), contentType: 'application/json' });

    expect(hardFailures, 'Production usability guardrails should have no hard failures').toEqual([]);
  });
});
