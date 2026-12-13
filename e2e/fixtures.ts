import { randomUUID } from 'node:crypto';
import { expect, type APIRequestContext, type APIResponse, type Page } from '@playwright/test';
import { coreURL } from './environment';

export { coreURL } from './environment';
const mailURL = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025';
export const demoPassword = process.env.SEED_DEMO_PASSWORD ?? 'Demo@123456';
export const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@cinema.local';
export const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@123456';
export const contactPhone = '0901234567';

export async function apiData<T>(response: APIResponse, status = 200): Promise<T> {
  expect(response.status()).toBe(status);
  return (await response.json()).data;
}

export async function login(page: Page, path: string, email: string, password = demoPassword) {
  await page.goto(path);
  const form = page.locator('form').filter({ has: page.locator('input[name="password"]') });
  await form.getByLabel('Email', { exact: true }).fill(email);
  await form.getByLabel('Mật khẩu', { exact: true }).fill(password);
  const loggedIn = page.waitForResponse(
    (response) =>
      response.url() === `${coreURL}/auth/login` && response.request().method() === 'POST',
  );
  await form.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const response = await loggedIn;
  expect(response.status()).toBe(200);
  const { data } = (await response.json()) as { data: { accessToken: string } };
  return data.accessToken;
}

type MailSummary = { ID: string; Subject: string; To: { Address: string }[] };

export async function readMail(api: APIRequestContext, email: string, subject: RegExp) {
  let found: MailSummary | undefined;
  await expect
    .poll(
      async () => {
        const response = await api.get(`${mailURL}/api/v1/search`, {
          params: { query: `to:${email}` },
        });
        expect(response.ok()).toBeTruthy();
        const { messages } = (await response.json()) as { messages: MailSummary[] | null };
        found = messages?.find(
          (mail) => subject.test(mail.Subject) && mail.To.some(({ Address }) => Address === email),
        );
        return found?.ID;
      },
      { timeout: 25_000, intervals: [250, 500, 1000] },
    )
    .toBeTruthy();
  const response = await api.get(`${mailURL}/api/v1/message/${found!.ID}`);
  expect(response.ok()).toBeTruthy();
  return (await response.json()) as {
    Text: string;
    Inline: { ContentType: string }[] | null;
  };
}

export async function registerCustomer(page: Page, request: APIRequestContext) {
  const email = `register-${randomUUID()}@example.test`;
  const password = 'CinemaE2E123';
  await page.goto('/register');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel(/^Mật khẩu/).fill(password);
  await page.getByLabel('Họ và tên').fill('Khách kiểm thử');
  await page.getByLabel('Số điện thoại').fill(contactPhone);
  const registration = page.waitForResponse(
    (response) =>
      response.url() === `${coreURL}/auth/register` && response.request().method() === 'POST',
  );
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  const response = await registration;
  expect(response.status()).toBe(201);
  const { data } = (await response.json()) as { data: { id: string } };
  await expect(page.getByText('Tài khoản đã được tạo.')).toBeVisible();

  const mail = await readMail(request, email, /xác thực/i);
  const link = mail.Text.match(/\/verify-email\?token=[A-Za-z0-9_%=-]+/)?.[0];
  expect(link).toBeTruthy();
  await page.goto(link!);
  await page.getByRole('button', { name: 'Xác thực email' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Xác thực email thành công' }),
  ).toBeVisible();
  return { id: data.id, email, password };
}

type Booking = {
  bookingId: string;
  code: string;
  showtimeId: string;
  qrToken: string;
  status: string;
};

export async function buyTicket(page: Page, guestEmail?: string) {
  await expect(page.getByRole('heading', { name: 'Chọn ghế' })).toBeVisible();
  const seats = page.getByRole('region', { name: 'Hàng ghế' });
  const seat = seats.locator('button[data-seat-status="available"]').first();
  await seat.click();
  await expect(seats.getByRole('button', { pressed: true })).toHaveCount(1);
  const combos = page.getByRole('region', { name: 'Bắp & nước' });
  await combos
    .getByRole('button', { name: /^Thêm / })
    .first()
    .click();
  if (guestEmail) {
    await page.getByLabel('Họ và tên', { exact: true }).fill('Khách kiểm thử');
    await page.getByLabel('Email nhận vé').fill(guestEmail);
    await page.getByLabel('Số điện thoại', { exact: true }).fill(contactPhone);
  } else {
    await expect(page.getByLabel('Email nhận vé')).toHaveValue('customer@cinema.local');
    await page.getByLabel('Số điện thoại', { exact: true }).fill(contactPhone);
  }
  await page.getByRole('button', { name: 'Tiếp tục thanh toán', exact: true }).click();
  await expect(page).toHaveURL(/\/booking\/result\?bookingId=/);
  const confirmPayment = page.getByRole('button', { name: 'Xác nhận thanh toán giả lập' });
  await expect(confirmPayment).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sao chép mã vé' })).toHaveCount(0);
  await expect(page.locator('.booking-ticket__qr')).toHaveCount(0);
  const payment = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      /\/api\/v1\/bookings\/[\da-f-]+\/payment$/.test(response.url()),
  );
  await confirmPayment.click();
  const response = await payment;
  expect(response.status()).toBe(200);
  const { data } = (await response.json()) as { data: Booking };
  expect(data.status).toBe('paid');
  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible();
  await expect(page.getByText('Đã thanh toán', { exact: true })).toBeVisible();
  await expect(page.locator('.booking-ticket__qr svg')).toBeVisible();
  return data;
}

export async function createCustomerScreening(request: APIRequestContext) {
  const { accessToken } = await apiData<{ accessToken: string }>(
    await request.post(`${coreURL}/auth/login`, {
      data: { email: adminEmail, password: adminPassword },
    }),
  );
  const headers = { Authorization: `Bearer ${accessToken}` };
  const cinemas = await apiData<{ id: string; name: string }[]>(
    await request.get(`${coreURL}/cinemas`),
  );
  const cinema = cinemas.find(({ name }) => name === 'Cinema Central');
  expect(cinema).toBeDefined();
  const cinemaPath = `${coreURL}/cinemas/${cinema!.id}`;
  const [rooms, genres, existing] = await Promise.all([
    request.get(cinemaPath + '/auditoriums').then(apiData<{ id: string }[]>),
    request.get(`${coreURL}/genres`).then(apiData<{ id: string }[]>),
    request.get(cinemaPath + '/showtimes', { headers }).then(apiData<{ endsAt: string }[]>),
  ]);
  const title = `Phim đặt vé E2E ${randomUUID()}`;
  const movie = await apiData<{ id: string }>(
    await request.post(`${coreURL}/movies`, {
      headers,
      data: { title, durationMinutes: 90, genreIds: [genres[0].id] },
    }),
    201,
  );
  const start = Math.max(
    Date.now() + 3 * 86_400_000,
    ...existing.map(({ endsAt }) => Date.parse(endsAt) + 3_600_000),
  );
  const showtime = await apiData<{ id: string }>(
    await request.post(cinemaPath + '/showtimes', {
      headers,
      data: {
        auditoriumId: rooms[0].id,
        movieId: movie.id,
        format: '2D',
        startsAt: new Date(start).toISOString(),
        endsAt: new Date(start + 3 * 3_600_000).toISOString(),
      },
    }),
    201,
  );
  const statusURL = `${cinemaPath}/showtimes/${showtime.id}/status`;
  await apiData(await request.patch(statusURL, { headers, data: { status: 'scheduled' } }));
  await apiData(await request.patch(statusURL, { headers, data: { status: 'on_sale' } }));
  return movie.id;
}

export async function chooseShowtime(page: Page, movieId: string) {
  await page.goto(`/movie/${movieId}/showtimes`);
  await page
    .getByRole('button', { name: /, Cinema Central, / })
    .first()
    .click();
  await page.getByRole('link', { name: 'Chọn ghế', exact: true }).click();
}
