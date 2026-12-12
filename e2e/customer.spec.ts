import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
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

test('registration, email verification, login and booking history', async ({ page, request }) => {
  const { email, password } = await registerCustomer(page, request);
  await login(page, '/login', email, password);
  await expect(page).toHaveURL(/\/account$/);
  await page.goto('/account/bookings');
  await expect(page.getByRole('heading', { name: 'Lịch sử mua vé' })).toBeVisible();
  await expect(page.getByText('Chưa có đơn đặt vé.')).toBeVisible();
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
});
