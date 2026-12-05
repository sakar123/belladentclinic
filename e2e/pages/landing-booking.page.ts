import { expect, type Page } from '@playwright/test';

export class LandingBookingPage {
  constructor(private readonly page: Page) {}

  async open() {
    await this.page.goto('/book-appointment/');
    await expect(this.page.getByRole('heading', { name: 'Request an appointment' })).toBeVisible();
  }

  async fill(values: {
    fullName: string;
    email: string;
    phone: string;
    gender: 'Male' | 'Female' | 'Other' | 'Prefer not to say';
    date?: { year: string; month: string; day: string };
    time: string;
    message?: string;
  }) {
    await this.page.locator('input[name="fullName"]').fill(values.fullName);
    await this.page.locator('input[name="email"]').fill(values.email);
    await this.page.locator('input[name="phone"]').fill(values.phone);
    await this.page.locator('select[name="gender"]').selectOption(values.gender);
    const day = this.page.getByRole('combobox', { name: 'Day', exact: true });
    await expect(day).toBeEnabled();
    if (values.date) {
      await this.page.getByRole('combobox', { name: 'Year', exact: true }).selectOption(values.date.year);
      await this.page.getByRole('combobox', { name: 'Month', exact: true }).selectOption(values.date.month);
      await day.selectOption(values.date.day);
    } else {
      const firstDay = await day.locator('option:enabled').first().getAttribute('value');
      if (!firstDay) throw new Error('Booking has no selectable dates');
      await day.selectOption(firstDay);
    }
    await this.page.locator('select[name="time"]').selectOption(values.time);
    if (values.message) await this.page.locator('textarea[name="message"]').fill(values.message);
  }

  submitButton() {
    return this.page.getByRole('button', { name: 'Request appointment' });
  }
}
