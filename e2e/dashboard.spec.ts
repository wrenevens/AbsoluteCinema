import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import {
  adminEmail,
  adminPassword,
  apiData,
  buyTicket,
  chooseShowtime,
  coreURL,
  createCustomerScreening,
  login,
} from './fixtures';

test.use({ locale: 'en-US', timezoneId: 'America/Los_Angeles' });

test('dashboard charts and rankings reflect a paid booking', async ({
  page,
  request,
}, testInfo) => {
  test.setTimeout(60_000);
  const movieId = await createCustomerScreening(request);
  await chooseShowtime(page, movieId);
  const booking = await buyTicket(page, `dashboard-${randomUUID()}@example.test`);
  const { startsAt, movieTitle } = await apiData<{ startsAt: string; movieTitle: string }>(
    await request.get(`${coreURL}/showtimes/${booking.showtimeId}/seats`),
  );
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(
    new Date(startsAt),
  );

  await login(page, '/admin', adminEmail, adminPassword);
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  const dashboard = page.getByRole('region', { name: 'Phân tích kinh doanh' });
  const cinemas = dashboard.getByRole('combobox', { name: 'Cụm rạp', exact: true });
  await expect(cinemas).toBeEnabled();
  await expect(cinemas).toHaveValue('');
  await expect(cinemas.locator('option').filter({ hasText: 'Cinema Riverside' })).toHaveCount(1);
  await dashboard.getByLabel('Khoảng thời gian').selectOption('custom');
  await dashboard.getByLabel('Từ ngày').fill(day.split('-').reverse().join('/'));
  await dashboard.getByLabel('Đến ngày').fill(day.split('-').reverse().join('/'));
  await dashboard.getByRole('combobox', { name: 'Phim', exact: true }).selectOption(movieId);
  const analytics = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return (
      url.pathname.endsWith('/reports/analytics') && url.searchParams.get('movieId') === movieId
    );
  });
  await dashboard.getByRole('button', { name: 'Áp dụng' }).click();
  const { data } = await (await analytics).json();
  const reportURL = new URL((await analytics).url());
  expect(reportURL.searchParams.get('from')).toBe(day);
  expect(reportURL.searchParams.get('to')).toBe(day);
  expect(data.totals).toMatchObject({ sold: 1, showtimes: 1 });
  expect(data.totals.revenue).toBeGreaterThan(0);

  const timeSeries = page.getByRole('region', { name: 'Doanh thu theo thời gian' });
  await expect(timeSeries.locator('svg.recharts-surface')).toBeVisible();
  await page.getByLabel('So sánh theo').selectOption('byMovie');
  const comparison = page.getByRole('region', { name: 'Doanh thu theo phim' });
  await expect(comparison.locator('svg.recharts-surface')).toBeVisible();
  const ranking = page.getByRole('region', { name: 'Top phim theo số vé bán' });
  const movie = ranking.getByRole('listitem').filter({ hasText: movieTitle });
  await expect(movie.getByText('1 vé', { exact: true })).toBeVisible();

  const evidence = testInfo.outputPath('admin-dashboard-sales.png');
  await page.screenshot({ path: evidence, fullPage: true });
  await testInfo.attach('admin-dashboard-sales', { path: evidence, contentType: 'image/png' });

  const from = new Date(Date.parse(day) - 151 * 86_400_000).toISOString().slice(0, 10);
  await page.goto(`/admin/reports/revenue?range=custom&from=${from}&to=${day}&movie=${movieId}`);
  const [year, month] = day.split('-');
  await expect(page.getByRole('cell', { name: `${month}/${year}`, exact: true })).toBeVisible();
});

test('manager dashboard stays scoped to the assigned cinema', async ({ page, request }) => {
  const cinemas = await apiData<{ id: string; name: string }[]>(
    await request.get(`${coreURL}/cinemas`),
  );
  const assignedCinema = cinemas.find(({ name }) => name === 'Cinema Central');
  const otherCinema = cinemas.find(({ name }) => name === 'Cinema Riverside');
  expect(assignedCinema).toBeDefined();
  expect(otherCinema).toBeDefined();

  await login(page, '/admin', 'manager@cinema.local');
  await expect(page).toHaveURL(/\/admin\/dashboard$/);
  const report = page.waitForResponse((response) =>
    new URL(response.url()).pathname.endsWith('/reports/analytics'),
  );
  await page.goto(`/admin/dashboard?cinema=${otherCinema!.id}`);
  const response = await report;
  expect(response.status()).toBe(200);
  expect(new URL(response.url()).searchParams.get('branchId')).toBe(assignedCinema!.id);

  const dashboard = page.getByRole('region', { name: 'Phân tích kinh doanh' });
  const cinemaFilter = dashboard.getByRole('combobox', { name: 'Cụm rạp', exact: true });
  await expect(cinemaFilter).toBeDisabled();
  await expect(cinemaFilter).toHaveValue(assignedCinema!.id);
});

test('staff cannot open dashboard analytics', async ({ page }) => {
  await login(page, '/admin', 'staff@cinema.local');
  await expect(page).toHaveURL(/\/admin\/check-in$/);
  await page.goto('/admin/dashboard');
  await expect(page.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Phân tích kinh doanh' })).toHaveCount(0);
});

test('admin deep link survives reload and navigation between lazy routes', async ({ page }) => {
  await login(page, '/admin/reports/revenue', adminEmail, adminPassword);
  const revenue = page.getByRole('heading', { name: 'Báo cáo doanh thu', exact: true });
  await expect(revenue).toBeVisible();

  await page.reload();
  await expect(revenue).toBeVisible();
  const navigation = page.getByRole('navigation', { name: 'Điều hướng quản trị' });
  await navigation.getByRole('link', { name: 'Tổng quan', exact: true }).click();
  await expect(page.getByRole('region', { name: 'Phân tích kinh doanh' })).toBeVisible();

  await page.goBack();
  await expect(revenue).toBeVisible();

  await page.goto('/%61dmin/reports/revenue');
  await expect(revenue).toBeVisible();

  await page.goto('/admin/unknown-page');
  await expect(page.getByRole('heading', { name: 'Không tìm thấy trang' })).toBeVisible();
  await expect(navigation).toBeVisible();
});
