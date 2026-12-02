import { expect, type Page } from '@playwright/test';

export class PortalPage {
  constructor(private readonly page: Page) {}

  async openSection(path: string, heading: string) {
    await this.page.goto(path);
    await expect(this.page.getByRole('heading', { name: heading, exact: true })).toBeVisible();
  }
}
