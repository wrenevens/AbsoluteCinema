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

test('the year calendar has one tab stop for dates and moves focus across years', async ({
  page,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
  await login(page, '/admin/showtimes/calendar', adminEmail, adminPassword);
  const calendar = page.getByRole('group', { name: 'Chọn ngày chiếu' });
  const selected = calendar.getByRole('button', { pressed: true });
  const currentYear = Number((await selected.getAttribute('data-calendar-date'))?.slice(0, 4));
  await expect(calendar.locator('button[data-calendar-date][tabindex="0"]')).toHaveCount(1);
  await calendar.getByRole('button', { name: 'Năm sau' }).press('Enter');
  await page.keyboard.press('Tab');
  await expect(
    calendar.getByRole('button', { name: `1, tháng 1, năm ${currentYear + 1}`, exact: true }),
  ).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  const lastDay = calendar.getByRole('button', {
    name: `31, tháng 12, năm ${currentYear}`,
    exact: true,
  });
  await expect(lastDay).toBeFocused();
  await expect(lastDay).toHaveAttribute('aria-pressed', 'false');
  await expect(selected).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(lastDay).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Tab');
  await expect(calendar.locator('button[data-calendar-date]:focus')).toHaveCount(0);
});

test('creates a centered seat layout and saves bulk edits from both room pages', async ({
  page,
  request,
}) => {
  const token = await login(page, '/admin/rooms/create', adminEmail, adminPassword);
  const headers = { Authorization: `Bearer ${token}` };
  const cinema = await apiData<{ id: string }>(
    await request.post(`${coreURL}/cinemas`, {
      headers,
      data: {
        name: `Rạp bố trí ghế ${randomUUID().slice(0, 8)}`,
        address: '1 Đường Kiểm Thử',
        city: 'Hà Nội',
      },
    }),
    201,
  );
  await page.reload();
  const roomName = `Phòng bố trí ghế ${randomUUID().slice(0, 8)}`;
  await page.getByRole('combobox', { name: 'Cụm rạp' }).selectOption(cinema.id);
  await page.getByLabel('Tên phòng').fill(roomName);
  await page.getByLabel('Số hàng').fill('2');
  await page.getByLabel('Số cột').fill('4');
  await page.getByRole('button', { name: 'Tạo sơ đồ ghế' }).click();

  const map = page.getByRole('application', { name: /Sơ đồ ghế Phòng bố trí ghế/ });
  const canvas = map.locator('.konvajs-content');
  await expect(canvas).toBeVisible();
  await expect
    .poll(async () => {
      const [viewport, stage] = await Promise.all([map.boundingBox(), canvas.boundingBox()]);
      return viewport && stage
        ? Math.abs(viewport.x + viewport.width / 2 - stage.x - stage.width / 2)
        : Infinity;
    })
    .toBeLessThan(2);

  await canvas.click({ position: { x: 64, y: 100 } });
  await page.getByRole('menuitem', { name: 'Ghế VIP' }).click();
  async function dragSeats(from: [number, number], to: [number, number]) {
    await canvas.scrollIntoViewIfNeeded();
    const bounds = await canvas.boundingBox();
    if (!bounds) throw new Error('Seat canvas is not visible');
    await page.mouse.move(bounds.x + from[0], bounds.y + from[1]);
    await page.mouse.down();
    await page.mouse.move(bounds.x + to[0], bounds.y + to[1], { steps: 5 });
    await expect(page.getByTestId('seat-selection-marquee')).toBeVisible();
    await expect(page.getByRole('menu', { name: /Tuỳ chọn cho/ })).toHaveCount(0);
    await page.mouse.up();
    await expect(page.getByTestId('seat-selection-marquee')).toHaveCount(0);
  }

  // Drag backwards over A3 and A4.
  await dragSeats([228, 115], [158, 85]);
  const bulkMenu = page.getByRole('menu', { name: 'Tuỳ chọn cho 2 ô' });
  await expect(bulkMenu).toBeInViewport();
  await bulkMenu.getByRole('menuitem', { name: 'Ghế VIP' }).click();
  await page.getByRole('button', { name: 'Lưu phòng và sơ đồ' }).click();
  await expect(page).toHaveURL(/\/admin\/rooms$/);
  await page.getByRole('searchbox').fill(roomName);
  await page.getByRole('link', { name: `Chỉnh sửa ${roomName}` }).click();

  const editor = page.getByTestId('seat-layout-editor');
  await expect(editor).toHaveAttribute('data-layout', /"cells":\[\["vip","standard","vip","vip"/);
  // The keyboard path opens the same menu and disallows pairs across rows.
  await map.press('Space');
  await map.press('ArrowDown');
  await map.press('Space');
  await map.press('Enter');
  await expect(bulkMenu.getByRole('menuitem', { name: 'Ghế đôi' })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(bulkMenu).toHaveCount(0);

  await dragSeats([50, 85], [125, 115]);
  await bulkMenu.getByRole('menuitem', { name: 'Ghế đôi' }).click();

  const viewportBounds = await map.boundingBox();
  const stageBounds = await canvas.boundingBox();
  if (!viewportBounds || !stageBounds) throw new Error('Seat map is not visible');
  const outsideRight = viewportBounds.x + viewportBounds.width - stageBounds.x + 4;
  await dragSeats([158, 85], [outsideRight, 115]);
  await bulkMenu.getByRole('menuitem', { name: 'Xoá ghế đã chọn' }).click();
  await page.getByRole('button', { name: 'Lưu sơ đồ' }).click();
  await expect(page.getByText('Đã lưu sơ đồ ghế.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(editor).toHaveAttribute(
    'data-layout',
    /"cells":\[\["couple-start","couple-end","empty","empty"/,
  );
});

test('keyboard editing scrolls a 100-column seat map on tablet', async ({ page, request }) => {
  test.setTimeout(60_000);
  await page.setViewportSize({ width: 768, height: 900 });
  const token = await login(page, '/admin/rooms', adminEmail, adminPassword);
  const headers = { Authorization: `Bearer ${token}` };
  const cinema = await apiData<{ id: string; name: string }>(
    await request.post(`${coreURL}/cinemas`, {
      headers,
      data: {
        name: `Rạp sơ đồ E2E ${randomUUID().slice(0, 8)}`,
        address: '1 Đường Kiểm Thử',
        city: 'Hà Nội',
      },
    }),
    201,
  );
  const name = 'Phòng 100 cột';
  const room = await apiData<{ id: string }>(
    await request.post(`${coreURL}/cinemas/${cinema.id}/auditoriums`, {
      headers,
      data: { name, width: 100, height: 2 },
    }),
    201,
  );
  await page.goto(`/admin/rooms/${room.id}`);
  const map = page.getByRole('application', { name: /100 cột/ });
  await expect(map).toHaveCSS('overflow-x', 'auto');
  await map.focus();
  for (let column = 1; column < 100; column++) await page.keyboard.press('ArrowRight');
  await expect(page.getByText(/^A100 ·/)).toBeVisible();
  expect(await map.evaluate((element) => element.scrollLeft)).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  const option = page.getByRole('menuitem', { name: 'Ghế thường' });
  await expect(option).toBeFocused();
  await expect(option).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(map).toBeFocused();
});

test('cancelling combo deletion keeps the item until deletion is confirmed', async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 768, height: 900 });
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
  const tableViewport = page.getByRole('region', { name: 'Cuộn ngang bảng dữ liệu' });
  await tableViewport.press('ArrowRight');
  await expect
    .poll(() => tableViewport.evaluate((element) => element.scrollLeft))
    .toBeGreaterThan(0);
  const row = page.getByRole('row').filter({ hasText: name });
  const remove = row.getByRole('button', { name: 'Xóa', exact: true });
  const deletionUrl = `${coreURL}/combos/${combo.id}`;
  const attempts: string[] = [];
  page.on('request', (request) => {
    if (request.url() === deletionUrl && request.method() === 'DELETE')
      attempts.push(request.url());
  });

  const dialog = page.getByRole('dialog', { name: `Xóa combo “${name}”?` });
  await remove.click();
  await expect(dialog.getByRole('button', { name: 'Quay lại' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(remove).toBeFocused();
  await expect(row).toBeVisible();
  expect(attempts).toHaveLength(0);

  await remove.click();
  const deleted = page.waitForResponse(
    (response) => response.url() === deletionUrl && response.request().method() === 'DELETE',
  );
  await dialog.getByRole('button', { name: 'Xác nhận xóa' }).click();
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
