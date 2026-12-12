import type { Page } from '@playwright/test';

export async function openHeaderSearch(page: Page) {
  if (page.viewportSize()!.width < 768) {
    await page.getByRole('button', { name: 'Mở tìm kiếm', exact: true }).click();
  }
}
