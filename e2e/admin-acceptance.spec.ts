import { randomUUID } from 'node:crypto';
import { expect, test, type Page, type TestInfo } from '@playwright/test';
import { adminEmail, adminPassword, apiData, coreURL, login } from './fixtures';

async function capture(page: Page, testInfo: TestInfo, name: string) {
  const path = testInfo.outputPath(`${name}.png`);
  await page.screenshot({ path });
  await testInfo.attach(name, { path, contentType: 'image/png' });
}

test('tablet navigation keeps keyboard focus and restores it on close', async ({
  page,
}, testInfo) => {
  await page.setViewportSize({ width: 768, height: 1024 });
  await login(page, '/admin/dashboard', adminEmail, adminPassword);
  await expect(page.getByRole('region', { name: 'Phân tích kinh doanh' })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth === document.documentElement.clientWidth,
    ),
  ).toBe(true);
  await capture(page, testInfo, 'admin-dashboard-tablet');

  const menu = page.getByRole('button', { name: 'Mở thanh điều hướng' });
  const dialog = page.getByRole('dialog', { name: 'Thanh điều hướng quản trị' });
  const close = dialog.getByRole('button', { name: 'Đóng thanh điều hướng' });
  await page.getByRole('link', { name: 'Bỏ qua điều hướng' }).focus();
  await page.keyboard.press('Tab');
  await expect(menu).toBeFocused();
  await expect(menu).toHaveCSS('outline-style', 'solid');
  await page.keyboard.press('Enter');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('button', { name: 'Đăng xuất' })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await capture(page, testInfo, 'admin-navigation-tablet');
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(menu).toBeFocused();

  await menu.press('Enter');
  await dialog.getByRole('link', { name: 'Báo cáo doanh thu' }).press('Enter');
  await expect(page.getByRole('heading', { name: 'Báo cáo doanh thu', exact: true })).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(menu).toBeFocused();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth === document.documentElement.clientWidth,
    ),
  ).toBe(true);

  await menu.press('Enter');
  await expect(dialog).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(dialog).toBeHidden();
  await expect(page.getByRole('navigation', { name: 'Điều hướng quản trị' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Thu gọn thanh điều hướng' })).toBeFocused();
  await capture(page, testInfo, 'admin-revenue-desktop');
});

test('cancelling combo deletion keeps the item until deletion is confirmed', async ({
  page,
  request,
}) => {
  const token = await login(page, '/admin/concessions/combos', adminEmail, adminPassword);
  const name = `Combo nghiệm thu ${randomUUID()}`;
  const combo = await apiData<{ id: string }>(
    await request.post(`${coreURL}/combos`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { name, price: 49000 },
    }),
    201,
  );
  await page.getByRole('searchbox', { name: 'Tìm kiếm combo' }).fill(name);
  const row = page.getByRole('row').filter({ hasText: name });
  const remove = row.getByRole('button', { name: 'Xóa', exact: true });
  const deletionUrl = `${coreURL}/combos/${combo.id}`;
  const attempts: string[] = [];
  page.on('request', (request) => {
    if (request.url() === deletionUrl && request.method() === 'DELETE')
      attempts.push(request.url());
  });

  const cancelling = page.waitForEvent('dialog');
  await Promise.all([remove.click(), cancelling.then((prompt) => prompt.dismiss())]);
  await expect(row).toBeVisible();
  expect(attempts).toHaveLength(0);

  const confirming = page.waitForEvent('dialog');
  const deleted = page.waitForResponse(
    (response) => response.url() === deletionUrl && response.request().method() === 'DELETE',
  );
  await Promise.all([
    remove.click(),
    confirming.then(async (prompt) => {
      expect(prompt.type()).toBe('confirm');
      expect(prompt.message()).toContain(name);
      await prompt.accept();
    }),
  ]);
  expect((await deleted).status()).toBe(204);
  await expect(row).toHaveCount(0);
  expect(attempts).toHaveLength(1);
});

test('staff cannot access the revenue report in the UI or API', async ({
  page,
  request,
}, testInfo) => {
  const token = await login(page, '/admin/reports/revenue', 'staff@cinema.local');
  await expect(page.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Báo cáo doanh thu' })).toHaveCount(0);
  const response = await request.get(`${coreURL}/reports/analytics`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.status()).toBe(403);
  await capture(page, testInfo, 'staff-revenue-access-denied');
});
