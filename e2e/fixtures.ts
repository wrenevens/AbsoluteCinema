import { expect, type APIRequestContext, type Page } from '@playwright/test';

export const coreURL = process.env.VITE_CORE_API_URL ?? 'http://localhost:3000/api/v1';
const mailURL = process.env.E2E_MAILPIT_URL ?? 'http://localhost:8025';
export const demoPassword = process.env.SEED_DEMO_PASSWORD ?? 'Demo@123456';
export const adminEmail = process.env.SEED_ADMIN_EMAIL ?? 'admin@cinema.local';
export const adminPassword = process.env.SEED_ADMIN_PASSWORD ?? 'Admin@123456';
export const contactPhone = '0901234567';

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
  const payment = page.waitForResponse(
    (response) =>
      response.request().method() === 'POST' &&
      /\/api\/v1\/bookings\/[\da-f-]+\/payment$/.test(response.url()),
  );
  await page.getByRole('button', { name: 'Xác nhận thanh toán giả lập' }).click();
  const response = await payment;
  expect(response.status()).toBe(200);
  const { data } = (await response.json()) as { data: Booking };
  expect(data.status).toBe('paid');
  await expect(page.getByRole('heading', { name: 'Thanh toán thành công' })).toBeVisible();
  await expect(page.getByText('Đã thanh toán', { exact: true })).toBeVisible();
  await expect(page.locator('.booking-ticket__qr svg')).toBeVisible();
  return data;
}

export async function chooseSeededShowtime(page: Page) {
  await page.goto('/showtimes');
  await page
    .getByRole('button', { name: /, Cinema Central, / })
    .first()
    .click();
  await page.getByRole('link', { name: 'Chọn ghế', exact: true }).click();
}
