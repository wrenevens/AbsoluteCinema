import { useComposeWeb } from './environment';
import { randomUUID } from 'node:crypto';
import { expect, test, type WebSocket } from '@playwright/test';
import type { Movie } from '../apps/web/src/types';
import {
  buyTicket,
  chooseShowtime,
  createCustomerScreening,
  contactPhone,
  login,
  readMail,
  registerCustomer,
} from './fixtures';

let movieId: string;
test.beforeAll(async ({ request }) => {
  movieId = await createCustomerScreening(request);
});

test('the Compose SPA enforces a content security policy on deep links', async ({ page }) => {
  test.skip(!useComposeWeb, 'The Vite development server does not serve the production policy.');
  const response = await page.goto('/showtimes');
  const policy = await response?.headerValue('content-security-policy');
  expect(policy).toContain("script-src 'self';");
  expect(policy).toContain("object-src 'none'");
  expect(policy).toContain("frame-ancestors 'none'");
  expect(policy).toContain('https://www.youtube-nocookie.com');
  await expect(page.getByRole('combobox', { name: 'Tìm phim' })).toBeVisible();
});

test('featured posters slide on desktop and mobile and respect reduced motion', async ({
  page,
  baseURL,
}) => {
  const movies = ['/images/demo/train-to-busan.png', '/images/cinema.png'].map(
    (poster, index): Movie => ({
      id: randomUUID(),
      title: `Featured movie ${index + 1}`,
      posterUrl: new URL(poster, baseURL).href,
      description: null,
      durationMinutes: 100,
      releaseDate: null,
      score: 8.5,
      ageRating: null,
      director: null,
      actors: null,
      language: null,
      trailerUrl: null,
      genreIds: [],
      createdAt: '2026-12-01T00:00:00.000Z',
    }),
  );
  await page.route(
    (url) =>
      url.pathname.endsWith('/movies') &&
      url.searchParams.get('limit') === '5' &&
      url.searchParams.get('sortBy') === 'recommended',
    (route) =>
      route.fulfill({
        headers: { 'Access-Control-Allow-Origin': '*' },
        json: {
          success: true,
          data: movies,
          meta: { pagination: { page: 1, limit: 5, totalItems: movies.length, totalPages: 1 } },
        },
      }),
  );

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const featured = page.getByRole('region', { name: 'Phim gợi ý' });
  const next = featured.getByRole('button', { name: 'Phim tiếp theo' });
  const detail = featured.getByRole('link', { name: 'Xem chi tiết' });
  const backdrops = featured.locator('.featured-movies__backdrop-image');
  const clickAndReadAnimations = () =>
    next.evaluate(async (button) => {
      button.click();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const carousel = button.closest('.featured-movies');
      const count = (selector: string) =>
        carousel
          ?.querySelector(selector)
          ?.getAnimations({ subtree: true })
          .filter((animation) => Number(animation.effect?.getTiming().duration) > 50).length ?? 0;
      return {
        posters: count('.featured-movies__viewport'),
        backdrop: count('.featured-movies__backdrop'),
      };
    });

  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(detail).toHaveAttribute('href', `/movies/${movies[0].id}`);
    await expect(featured.locator('.featured-movies__card--3 .catalog-card__score')).toHaveText(
      '8.5/10',
    );
    await expect(backdrops.nth(0)).toHaveCSS('opacity', '1');
    await expect(backdrops.nth(1)).toHaveCSS('opacity', '0');
    const animations = await clickAndReadAnimations();
    expect(animations.posters).toBeGreaterThan(0);
    expect(animations.backdrop).toBeGreaterThan(0);
    await expect(detail).toHaveAttribute('href', `/movies/${movies[1].id}`);
    await expect(backdrops.nth(1)).toHaveCSS('opacity', '1');
    await expect(next).toBeEnabled();
  }

  await page.emulateMedia({ reducedMotion: 'reduce' });
  expect(await clickAndReadAnimations()).toEqual({ posters: 0, backdrop: 0 });
  await expect(detail).toHaveAttribute('href', `/movies/${movies[0].id}`);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  await expect(detail).toHaveAttribute('href', `/movies/${movies[0].id}`);
  await expect(detail).toHaveAttribute('href', `/movies/${movies[1].id}`, { timeout: 7_000 });
  await expect(detail).toHaveAttribute('href', `/movies/${movies[0].id}`, { timeout: 7_000 });
});

test('registration, email verification, profile editing and booking history', async ({
  page,
  request,
}) => {
  await page.goto('/register');
  await page.getByLabel('Email', { exact: true }).fill('khong-phai-email');
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText('Nhập địa chỉ email hợp lệ.');
  await page.getByLabel('Email', { exact: true }).fill('kiem-tra@example.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill('Cinema42');
  await page.getByLabel('Họ và tên', { exact: true }).fill('Khách thử nghiệm');
  const phone = page.getByLabel('Số điện thoại');
  await phone.fill('090123456x');
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await expect(phone).toHaveAccessibleDescription(/Nhập từ 9 đến 15 chữ số/);
  const { email, password } = await registerCustomer(page, request);
  await login(page, '/login', email, password);
  await expect(page).toHaveURL(/\/account$/);

  await page.goto('/account/edit');
  const loginEmail = page.getByLabel('Email đăng nhập');
  await expect(loginEmail).toHaveValue(email);
  await expect(loginEmail).toBeDisabled();
  await expect(loginEmail).toHaveCSS('cursor', 'not-allowed');
  await page.getByLabel('Họ và tên').fill('Khách cập nhật');
  const save = page.getByRole('button', { name: 'Lưu thay đổi' });
  await phone.fill('12345678');
  await save.click();
  await expect(phone).toHaveAccessibleDescription(/Nhập từ 9 đến 15 chữ số/);
  await expect(page).toHaveURL(/\/account\/edit$/);
  await phone.fill('090 987 654 321 234');
  await save.click();
  await expect(page).toHaveURL(/\/account$/);
  await page.reload();
  const details = page.locator('.account-details');
  await expect(details.getByText('Khách cập nhật', { exact: true })).toBeVisible();
  await expect(details.getByText('090987654321234', { exact: true })).toBeVisible();
  await expect(details.getByText(email, { exact: true })).toBeVisible();

  await page.goto('/account/bookings');
  await expect(page.getByRole('heading', { name: 'Lịch sử mua vé' })).toBeVisible();
  await expect(page.getByText('Chưa có đơn đặt vé.')).toBeVisible();
});

test('movie search exposes options only when available and supports keyboard selection', async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/');
  const search = page.getByRole('combobox', { name: 'Tìm phim' });
  const suggestions = page.getByRole('listbox', { name: 'Phim gợi ý' });
  await search.fill('zzzz-no-movie');
  await expect(page.getByText(/Không có gợi ý/)).toBeVisible();
  await expect(search).toHaveAttribute('aria-expanded', 'false');
  await expect(suggestions).toHaveCount(0);
  await search.fill('Phim đặt vé E2E');
  await expect(suggestions.getByRole('option').first()).toBeVisible();
  await expect(search).toHaveAttribute('aria-expanded', 'true');
  await search.press('ArrowDown');
  await expect(suggestions.getByRole('option', { selected: true })).toBeVisible();
  await search.press('Escape');
  await expect(search).toBeFocused();
  await expect(search).toHaveAttribute('aria-expanded', 'false');
  await expect(search).toHaveValue('Phim đặt vé E2E');
  await search.press('ArrowDown');
  await search.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/movies/${movieId}$`));
});

test.describe('mobile navigation', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('touch opens pages and the avatar menu contains account actions', async ({ page }) => {
    await page.goto('/');
    const menu = page.locator('.cinema-header__menu');
    const trigger = menu.locator('summary');

    await trigger.tap();
    await trigger.focus();
    // Some mobile browsers blur the trigger before delivering a link click.
    await trigger.evaluate((summary) => summary.blur());
    await expect(menu).toHaveAttribute('open', '');
    await menu.getByRole('link', { name: 'Tra cứu vé' }).tap();
    await expect(page).toHaveURL(/\/lookup$/);
    await expect(menu).not.toHaveAttribute('open', '');

    await trigger.tap();
    await menu.getByRole('link', { name: 'Trợ lý' }).tap();
    await expect(page).toHaveURL(/\/chat$/);
    await trigger.tap();
    await menu.getByRole('link', { name: 'Trang chủ' }).tap();
    await expect(page).toHaveURL(/\/$/);

    await trigger.tap();
    await page.getByRole('combobox', { name: 'Tìm phim' }).tap();
    await expect(menu).not.toHaveAttribute('open', '');

    await trigger.tap();
    await page.getByRole('button', { name: 'Menu tài khoản' }).tap();
    await expect(menu).not.toHaveAttribute('open', '');
    const dialog = page.getByRole('dialog', { name: 'Menu tài khoản' });
    await expect(dialog.getByRole('link', { name: 'Tra cứu vé' })).toHaveCount(0);
    await expect(dialog.getByRole('link', { name: 'Đăng ký' })).toBeVisible();
    await dialog.getByRole('link', { name: 'Đăng nhập' }).tap();
    await expect(page).toHaveURL(/\/login$/);
    await expect(dialog).not.toBeVisible();
  });
});

test('switching accounts in one browser conceals the previous account’s ticket', async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  const replacement = await registerCustomer(page, request);
  await login(page, '/login', 'customer@cinema.local');
  await chooseShowtime(page, movieId);
  const booking = await buyTicket(page);
  const receiptURL = page.url();
  await page.goto('/account/bookings');
  const originalTicket = page.locator('summary').filter({ hasText: booking.code });
  await expect(originalTicket).toBeVisible();
  await page.getByRole('link', { name: /Quản lý hồ sơ/ }).click();
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goBack();
  await expect(page.getByRole('link', { name: 'Đăng nhập để xem lịch sử' })).toBeVisible();
  await expect(originalTicket).toHaveCount(0);

  await login(page, '/login', replacement.email, replacement.password);
  await page.goto('/account/bookings');
  await expect(page.getByText('Chưa có đơn đặt vé.')).toBeVisible();
  await expect(originalTicket).toHaveCount(0);
  await page.goto(receiptURL);
  await expect(page.getByText('Không tìm thấy đơn đặt vé trong phiên này.')).toBeVisible();
  await expect(page.locator('.booking-ticket__qr')).toHaveCount(0);
});

test('signed-in customer buys a ticket and sees it in history', async ({ page, request }) => {
  const email = 'customer@cinema.local';
  await login(page, '/login', email);
  await expect(page).toHaveURL(/\/account$/);
  await chooseShowtime(page, movieId);
  const booking = await buyTicket(page);
  const mail = await readMail(request, email, new RegExp(booking.code));
  expect(mail.Inline).toEqual(
    expect.arrayContaining([expect.objectContaining({ ContentType: 'image/png' })]),
  );
  await page.goto('/account/bookings');
  await expect(page.locator('summary').filter({ hasText: booking.code })).toBeVisible();
});

test('ticket code is displayed and can be looked up after payment', async ({ page }) => {
  const email = 'customer@cinema.local';
  await login(page, '/login', email);
  await chooseShowtime(page, movieId);
  const booking = await buyTicket(page);
  await expect(page.getByRole('button', { name: 'Sao chép mã vé' })).toBeVisible();

  await page.goto('/lookup');
  const lookupCode = page.getByLabel('Mã đặt vé');
  await page.getByRole('button', { name: 'Tra cứu vé', exact: true }).press('Enter');
  await expect(lookupCode).toBeFocused();
  await expect(lookupCode).toHaveAttribute('aria-invalid', 'true');
  await expect(lookupCode).toHaveAccessibleDescription(/mã đặt vé/i);
  await lookupCode.fill(booking.code);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Số điện thoại').fill(contactPhone);
  await page.getByRole('button', { name: 'Tra cứu vé', exact: true }).click();
  const ticket = page.getByRole('article', { name: 'Thông tin vé' });
  await expect(ticket.getByText(booking.code, { exact: true }).first()).toBeVisible();
});

test('two tabs in the same browser share seat selections', async ({ page, context }) => {
  const second = await context.newPage();
  const seatRequest = (tab: typeof page) =>
    tab.waitForRequest((request) => request.method() === 'GET' && /\/seats$/.test(request.url()));
  const watchSeatSocket = (tab: typeof page) => {
    let current: WebSocket | undefined;
    let changes = 0;
    tab.on('websocket', (socket) => {
      if (!socket.url().endsWith('/seats/live')) return;
      socket.on('framereceived', ({ payload }) => {
        if (payload === '{"type":"seats.ready"}') current = socket;
        if (payload === '{"type":"seats.changed"}') changes += 1;
      });
      socket.on('close', () => {
        if (current === socket) current = undefined;
      });
    });
    return { ready: () => current !== undefined && !current.isClosed(), changes: () => changes };
  };
  const firstSocket = watchSeatSocket(page);
  const secondSocket = watchSeatSocket(second);
  const [firstRequest, secondRequest] = await Promise.all([
    seatRequest(page),
    seatRequest(second),
    chooseShowtime(page, movieId),
    chooseShowtime(second, movieId),
  ]);
  const session = firstRequest.headers()['x-booking-session'];
  expect(session).toMatch(/^[A-Za-z0-9_-]{43}$/);
  expect(secondRequest.headers()['x-booking-session']).toBe(session);
  expect(await context.cookies()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: 'absolute-cinema-booking-session',
        value: session,
        sameSite: 'Strict',
      }),
    ]),
  );

  const seats = (tab: typeof page) => tab.getByRole('region', { name: 'Hàng ghế' });
  const selectSeat = (tab: typeof page) =>
    seats(tab).locator('button[data-seat-status="available"]').first().click();
  const selected = (tab: typeof page) => seats(tab).getByRole('button', { pressed: true });
  await expect.poll(firstSocket.ready).toBe(true);
  await expect.poll(secondSocket.ready).toBe(true);
  const changesBefore = secondSocket.changes();
  await selectSeat(page);
  await expect.poll(secondSocket.changes).toBeGreaterThan(changesBefore);
  await expect(selected(page)).toHaveCount(1);
  await expect(selected(second)).toHaveCount(1);
  const timer = page.getByRole('timer').locator('time');
  await expect(timer).toHaveText(/^(05:00|04:[0-5][0-9])$/);
  const firstReading = await timer.textContent();
  await expect(timer).not.toHaveText(firstReading ?? '');
  await second.bringToFront();
  await expect(selected(second)).toHaveCount(1, { timeout: 10_000 });
  await expect(second.getByRole('timer')).toBeVisible();
  await selectSeat(second);
  await expect(selected(second)).toHaveCount(2);
  await page.bringToFront();
  await expect(selected(page)).toHaveCount(2, { timeout: 10_000 });
  await page.getByRole('button', { name: 'Bỏ chọn tất cả' }).click();
  await expect(selected(page)).toHaveCount(0);
  await expect(page.getByRole('timer')).toHaveCount(0);
});

test('guest buys a ticket, receives it by email and looks it up', async ({ page, request }) => {
  const email = `guest-${randomUUID()}@example.test`;
  await chooseShowtime(page, movieId);
  const booking = await buyTicket(page, email);
  const mail = await readMail(request, email, new RegExp(booking.code));
  expect(mail.Text).toContain(booking.code);
  expect(mail.Inline).toEqual(
    expect.arrayContaining([expect.objectContaining({ ContentType: 'image/png' })]),
  );
  await page.goto('/lookup');
  await page.getByLabel('Mã đặt vé').fill(booking.code);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Số điện thoại').fill(contactPhone);
  await page.getByRole('button', { name: 'Tra cứu vé', exact: true }).click();
  await expect(
    page.locator('article code').filter({ hasText: booking.code }).first(),
  ).toBeVisible();
  const cancel = page.getByRole('button', { name: 'Hủy vé', exact: true });
  await cancel.click();
  const dialog = page.getByRole('dialog', { name: 'Hủy đặt vé?' });
  await expect(dialog.getByRole('button', { name: 'Quay lại' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(cancel).toBeFocused();
  await cancel.click();
  await dialog.getByRole('button', { name: 'Xác nhận hủy' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Đã hủy vé' })).toBeVisible();
});
