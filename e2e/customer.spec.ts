import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { buyTicket, chooseSeededShowtime, contactPhone, login, readMail } from './fixtures';

test('registration, email verification, login and booking history', async ({ page, request }) => {
  const email = `register-${randomUUID()}@example.test`;
  const password = 'CinemaE2E123';
  await page.goto('/register');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel(/^Mật khẩu/).fill(password);
  await page.getByLabel('Họ và tên').fill('Khách kiểm thử');
  await page.getByLabel('Số điện thoại').fill(contactPhone);
  await page.getByRole('button', { name: 'Đăng ký', exact: true }).click();
  await expect(page.getByText('Tài khoản đã được tạo.')).toBeVisible();

  const mail = await readMail(request, email, /xác thực/i);
  const link = mail.Text.match(/\/verify-email\?token=[A-Za-z0-9_%=-]+/)?.[0];
  expect(link).toBeTruthy();
  await page.goto(link!);
  await page.getByRole('button', { name: 'Xác thực email' }).click();
  await expect(
    page.getByRole('status').filter({ hasText: 'Xác thực email thành công' }),
  ).toBeVisible();

  await login(page, '/login', email, password);
  await expect(page).toHaveURL(/\/account$/);
  await page.goto('/account/bookings');
  await expect(page.getByRole('heading', { name: 'Lịch sử mua vé' })).toBeVisible();
  await expect(page.getByText('Chưa có đơn đặt vé.')).toBeVisible();
});

test('signed-in customer buys a ticket and sees it in history', async ({ page, request }) => {
  const email = 'customer@cinema.local';
  await login(page, '/login', email);
  await expect(page).toHaveURL(/\/account$/);
  await chooseSeededShowtime(page);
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
  await chooseSeededShowtime(page);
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
