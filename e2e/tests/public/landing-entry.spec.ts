import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 390, height: 844 } });

test.describe('Read the clinic site during a script failure', () => {
  test.use({ javaScriptEnabled: false });

  test('visitor can see the home page and find booking and directions without scripts', async ({ page }) => {
    await page.goto('/');
    const heading = page.locator('main h1');
    await expect(heading).toBeVisible();
    const painted = await heading.evaluate((element) => {
      for (let parent: Element | null = element; parent; parent = parent.parentElement) {
        if (getComputedStyle(parent).opacity === '0') return false;
      }
      return true;
    });
    expect(painted, 'The primary heading should be painted before scripts run').toBe(true);
    await expect(page).toHaveTitle(/BellaDent Dental Clinic/);

    await page.locator('header summary').click();
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Get Directions' })).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: 'Book an Appointment' }).click();
    await expect(page.getByRole('heading', { name: 'Request an appointment' })).toBeVisible();
    await expect(page.getByRole('main').locator('a[href^="tel:"]')).toBeVisible();
  });
});

test('a new mobile visitor can reach the Nepali booking form', async ({ browser, baseURL }) => {
  const landing = new URL(baseURL ?? 'http://localhost:3001');
  const homes = landing.hostname === 'belladentclinic.com'
    ? [landing.origin, 'https://www.belladentclinic.com']
    : [landing.origin];

  for (const origin of homes) {
    const visitor = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: 'ne-NP', serviceWorkers: 'block' });
    try {
      const page = await visitor.newPage();
      await page.goto(origin);
      await expect(page.getByRole('main').getByRole('link', { name: 'Review & Follow' })).toHaveAttribute('href', '/review-us/');
      await page.getByRole('button', { name: 'Switch to Nepali' }).click();
      await page.locator('header summary').click();
      await page.getByRole('navigation').getByRole('link', { name: 'अपोइन्टमेन्ट बुक गर्नुहोस्' }).click();
      await expect(page).toHaveURL(new URL('/book-appointment/', landing.origin).href);
      await expect(page.getByRole('heading', { name: 'अपोइन्टमेन्टका लागि अनुरोध गर्नुहोस्' })).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('lang', 'ne');
      await expect(page.getByRole('main').locator('a[href^="tel:"]')).toHaveAttribute('href', /^tel:\+977[0-9]+$/);
      const date = page.getByRole('group', { name: 'रोजेको मिति (विक्रम संवत्)' });
      await expect(date.getByRole('combobox', { name: 'गते', exact: true })).toBeEnabled();
      await expect(page.getByRole('combobox', { name: 'रोजेको समय (नेपाल समय)', exact: true }).locator('option[value="10:00"]')).toHaveText('१०:००');
      await expect(page.getByRole('button', { name: 'अनुरोध पठाउनुहोस्' })).toBeEnabled();
    } finally {
      await visitor.close();
    }
  }
});
