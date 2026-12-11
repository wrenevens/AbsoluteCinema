import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { buildCheckInCode } from '../apps/web/src/features/booking/checkInCode';
import { adminEmail, adminPassword, buyTicket, coreURL, login } from './fixtures';

const save = (page: Page) => page.getByRole('button', { name: 'Lưu thay đổi', exact: true });
const tag = () => randomUUID().slice(0, 8);
const vietnamTime = (time: number) => new Date(time + 7 * 3_600_000).toISOString().slice(0, 16);
const adminNav = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Điều hướng quản trị' })
    .getByRole('link', { name, exact: true });

async function schedule(page: Page, start: number) {
  await page.getByLabel('Bắt đầu (giờ Việt Nam)').fill(vietnamTime(start));
  await page.getByLabel('Kết thúc (giờ Việt Nam)').fill(vietnamTime(start + 3 * 3_600_000));
  await save(page).click();
  await expect(page).toHaveURL(/\/admin\/showtimes\/[\da-f-]+\?cinema=/);
}

async function changeShowtimeStatus(page: Page, status: string) {
  page.once('dialog', (dialog) => dialog.accept());
  await page.getByRole('button', { name: status, exact: true }).click();
  await expect(page.locator('dd').filter({ hasText: status })).toBeVisible();
}

async function filterReport(page: Page, movie: string, date: string) {
  await page
    .getByRole('combobox', { name: 'Khoảng thời gian', exact: true })
    .selectOption('custom');
  await page.getByRole('combobox', { name: 'Phim', exact: true }).selectOption({ label: movie });
  await page.getByLabel('Từ ngày').fill(date);
  await page.getByLabel('Đến ngày').fill(date);
  await page.getByRole('button', { name: 'Áp dụng' }).click();
}

test('admin configures a cinema, auditorium layout, catalog, price, combo and screening', async ({
  page,
}) => {
  const id = tag();
  const cinema = `Rạp E2E ${id}`;
  const room = `Phòng E2E ${id}`;
  const genre = `Thể loại E2E ${id}`;
  const movie = `Phim E2E ${id}`;
  const combo = `Combo E2E ${id}`;

  await login(page, '/admin/branches', adminEmail, adminPassword);
  const addCinema = page.getByRole('button', { name: 'Thêm cụm rạp', exact: true });
  await addCinema.click();
  const cinemaDialog = page.getByRole('dialog', { name: 'Thêm cụm rạp' });
  await expect(cinemaDialog).toBeVisible();
  await cinemaDialog.getByLabel('Tên cụm rạp').fill('Bản nháp');
  await page.keyboard.press('Escape');
  await expect(cinemaDialog).toBeHidden();
  await expect(addCinema).toBeFocused();
  await addCinema.click();
  await expect(cinemaDialog.getByLabel('Tên cụm rạp')).toBeEmpty();
  await cinemaDialog.getByLabel('Tên cụm rạp').fill(cinema);
  await cinemaDialog.getByLabel('Địa chỉ').fill('1 Đường Kiểm Thử');
  await cinemaDialog.getByLabel('Tỉnh/thành').fill('Hà Nội');
  await save(page).click();
  await expect(cinemaDialog).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/branches$/);
  const cinemaSearch = page.getByRole('searchbox', { name: 'Tìm kiếm cụm rạp' });
  await cinemaSearch.fill(cinema);
  const cityFilter = page.getByRole('combobox', { name: 'Tỉnh/thành', exact: true });
  await cityFilter.selectOption('Hà Nội');
  await expect
    .poll(() => Object.fromEntries(new URL(page.url()).searchParams))
    .toMatchObject({ city: 'Hà Nội', q: cinema });
  await page.goBack();
  await expect(cityFilter).toHaveValue('all');
  await expect(cinemaSearch).toHaveValue(cinema);
  await page.goForward();
  await expect(cityFilter).toHaveValue('Hà Nội');
  await page.reload();
  await expect(cityFilter).toHaveValue('Hà Nội');
  await expect(cinemaSearch).toHaveValue(cinema);
  await page.getByRole('button', { name: `Chỉnh sửa ${cinema}`, exact: true }).click();
  const editCinema = page.getByRole('dialog', { name: 'Chỉnh sửa cụm rạp' });
  await expect(editCinema.getByLabel('Tên cụm rạp')).toHaveValue(cinema);
  await editCinema.getByLabel('Địa chỉ').fill('2 Đường Kiểm Thử');
  await save(page).click();
  await expect(editCinema).toBeHidden();
  await expect(cinemaSearch).toHaveValue(cinema);
  await expect(cityFilter).toHaveValue('Hà Nội');
  await expect(page.getByText('2 Đường Kiểm Thử', { exact: true })).toBeVisible();

  await adminNav(page, 'Phòng chiếu').click();
  await page.getByRole('link', { name: 'Thêm phòng', exact: true }).click();
  const roomForm = page.locator('main form').filter({ has: page.getByLabel('Tên phòng') });
  await roomForm.getByLabel(/^Cụm rạp/).selectOption({ label: cinema });
  await roomForm.getByLabel('Tên phòng').fill(room);
  await roomForm.getByLabel('Số hàng').fill('3');
  await roomForm.getByLabel('Số cột').fill('4');
  await roomForm.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/rooms$/);

  await adminNav(page, 'Sơ đồ ghế').click();
  await expect(page.getByRole('heading', { name: 'Sơ đồ ghế', exact: true })).toBeVisible();
  await page
    .getByRole('combobox', { name: 'Cụm rạp', exact: true })
    .selectOption({ label: cinema });
  await page
    .getByRole('combobox', { name: 'Phòng chiếu', exact: true })
    .selectOption({ label: room });
  const editor = page.getByTestId('seat-layout-editor');
  await expect(editor).toBeVisible();
  const scale = Number(await editor.getAttribute('data-scale'));
  // Konva uses a canvas. A1 is centered at (67, 96) in the unscaled editor.
  await editor.locator('canvas').click({ position: { x: 67 * scale, y: 96 * scale } });
  await page.getByRole('menuitem', { name: 'Ghế thường' }).click();
  await page.getByRole('button', { name: 'Lưu sơ đồ' }).click();
  await expect(page.getByText('Đã lưu sơ đồ ghế.', { exact: true })).toBeVisible();

  await adminNav(page, 'Thể loại phim').click();
  await page.getByRole('button', { name: 'Thêm thể loại', exact: true }).click();
  await page.getByLabel('Tên thể loại').fill(genre);
  await save(page).click();
  await expect(page.getByRole('dialog', { name: 'Thêm thể loại' })).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/genres$/);
  await page.getByRole('searchbox', { name: 'Tìm kiếm thể loại phim' }).fill(genre);
  await page.getByRole('button', { name: `Chỉnh sửa ${genre}`, exact: true }).click();
  const editGenre = page.getByRole('dialog', { name: 'Chỉnh sửa thể loại' });
  const updatedGenre = `${genre} mới`;
  await expect(editGenre.getByLabel('Tên thể loại')).toHaveValue(genre);
  await editGenre.getByLabel('Tên thể loại').fill(updatedGenre);
  await save(page).click();
  await expect(editGenre).toBeHidden();
  await expect(page.getByText(updatedGenre, { exact: true })).toBeVisible();

  await adminNav(page, 'Phim').click();
  await page.getByRole('button', { name: 'Thêm phim', exact: true }).click();
  await page.getByLabel('Tên phim').fill(movie);
  await page.getByLabel('Thời lượng (phút)').fill('105');
  await page.getByRole('dialog', { name: 'Thêm phim' }).getByLabel('Thể loại').selectOption({
    label: updatedGenre,
  });
  await save(page).click();
  await expect(page.getByRole('dialog', { name: 'Thêm phim' })).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/movies$/);
  await page.getByRole('searchbox', { name: 'Tìm kiếm phim' }).fill(movie);
  await page.getByRole('link', { name: `Xem chi tiết ${movie}`, exact: true }).click();
  await page.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  const editMovie = page.getByRole('dialog', { name: 'Chỉnh sửa phim' });
  await expect(editMovie.getByLabel('Tên phim')).toHaveValue(movie);
  await editMovie.getByLabel('Đạo diễn').fill('Đạo diễn E2E');
  await save(page).click();
  await expect(editMovie).toBeHidden();
  await expect(page.getByText('Đạo diễn E2E', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/admin\/movies\/[\da-f-]+$/);

  await adminNav(page, 'Bảng giá vé').click();
  await page.locator('a[href^="/admin/pricing/"][href$="/edit"]').first().click();
  const price = page.getByLabel('Giá vé (đồng)');
  await expect(price).toBeVisible();
  const editPriceLink = page.locator(`a[href="${new URL(page.url()).pathname}"]`);
  const originalPrice = await price.inputValue();
  const changedPrice = String(Number(originalPrice) + 1000);
  await price.fill(changedPrice);
  await save(page).click();
  await expect(page).toHaveURL(/\/admin\/pricing$/);
  await editPriceLink.click();
  await expect(price).toHaveValue(changedPrice);
  await price.fill(originalPrice);
  await save(page).click();
  await expect(page).toHaveURL(/\/admin\/pricing$/);

  await adminNav(page, 'Combo').click();
  await page.getByRole('button', { name: 'Thêm combo', exact: true }).click();
  await page.getByLabel('Tên combo').fill(combo);
  await page.getByLabel('Giá (đồng)').fill('49000');
  await save(page).click();
  await expect(page.getByRole('dialog', { name: 'Thêm combo' })).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/concessions\/combos$/);
  await page.getByRole('searchbox', { name: 'Tìm kiếm combo' }).fill(combo);
  const comboRow = page.getByRole('row').filter({ hasText: combo });
  await comboRow.getByRole('button', { name: 'Chỉnh sửa' }).click();
  const editCombo = page.getByRole('dialog', { name: 'Chỉnh sửa combo' });
  await expect(editCombo.getByLabel('Giá (đồng)')).toHaveValue('49000');
  await editCombo.getByLabel('Mô tả').fill('Combo cập nhật');
  await save(page).click();
  await expect(editCombo).toBeHidden();
  await expect(comboRow.getByText('Combo cập nhật')).toBeVisible();

  await adminNav(page, 'Suất chiếu').click();
  await page.locator('a[href^="/admin/showtimes/create"]').click();
  await page
    .getByRole('combobox', { name: 'Cụm rạp', exact: true })
    .selectOption({ label: cinema });
  await page.getByRole('combobox', { name: /^Phòng chiếu/ }).selectOption({ label: room });
  await page.getByLabel(/^Phim/).selectOption({ label: movie });
  await schedule(page, Date.now() + 10 * 86_400_000);
  await expect(page.getByRole('heading', { name: movie, exact: true })).toBeVisible();
  await changeShowtimeStatus(page, 'Đã lên lịch');
  await changeShowtimeStatus(page, 'Đang mở bán');
});

test('manager opens sales, staff checks in an attendee and manager completes the screening', async ({
  page,
  browser,
}) => {
  test.setTimeout(60_000);
  const token = await login(page, '/admin/showtimes/create', 'manager@cinema.local');
  const assignedCinema = await page
    .getByRole('combobox', { name: 'Cụm rạp', exact: true })
    .inputValue();
  const existing = await page.request.get(
    `${coreURL}/cinemas/${assignedCinema}/showtimes?limit=1`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  expect(existing.ok()).toBeTruthy();
  const { data } = (await existing.json()) as { data: { endsAt: string }[] };
  const start = Math.max(
    Date.now() + 4 * 86_400_000,
    Date.parse(data[0]?.endsAt ?? '') + 3_600_000 || 0,
  );
  await page.getByRole('combobox', { name: /^Phòng chiếu/ }).selectOption({ index: 1 });
  const movieSelect = page.getByLabel(/^Phim/);
  await movieSelect.selectOption({ index: 1 });
  const movie = (await movieSelect.locator('option:checked').textContent())!;
  await schedule(page, start);
  const showtimeURL = new URL(page.url());
  const showtime = showtimeURL.pathname.split('/').at(-1)!;
  const cinema = showtimeURL.searchParams.get('cinema')!;
  await changeShowtimeStatus(page, 'Đã lên lịch');
  await changeShowtimeStatus(page, 'Đang mở bán');

  const guest = await browser.newPage();
  try {
    await guest.goto(`/booking/${showtime}`);
    const booking = await buyTicket(guest, `ops-${tag()}@example.test`);
    const staff = await browser.newPage();
    try {
      await login(
        staff,
        `/admin/check-in/tickets?cinema=${cinema}&showtime=${showtime}`,
        'staff@cinema.local',
      );
      const row = staff.getByRole('row').filter({ hasText: booking.code });
      await expect(row.getByText('Đã thanh toán')).toBeVisible();
      await expect(staff.getByRole('combobox', { name: 'Cụm rạp', exact: true })).toBeDisabled();
      await expect(
        staff.getByRole('combobox', { name: 'Suất chiếu', exact: true }).locator('option:checked'),
      ).toContainText(movie);
      await staff.getByRole('main').getByRole('link', { name: 'Soát vé', exact: true }).click();
      await expect(staff.getByRole('heading', { name: 'Soát vé', exact: true })).toBeVisible();
      const screening = staff.getByRole('combobox', { name: 'Suất chiếu', exact: true });
      await screening.selectOption(showtime);
      await expect(screening).toHaveValue(showtime);
      const qr = buildCheckInCode(showtime, booking.qrToken);
      await staff.getByLabel('Nội dung QR').fill(qr);
      await staff.getByRole('button', { name: 'Xác nhận soát vé' }).click();
      await expect(staff.getByText(/Soát vé thành công/)).toBeVisible();
      await staff.getByLabel('Nội dung QR').fill(qr);
      await staff.getByRole('button', { name: 'Xác nhận soát vé' }).click();
      await expect(staff.getByText(/Vé đã được soát trước đó/)).toBeVisible();
      const roster = staff.getByRole('main').getByRole('link', { name: 'Danh sách vé' });
      await expect(roster).toHaveAttribute(
        'href',
        `/admin/check-in/tickets?cinema=${cinema}&showtime=${showtime}`,
      );
      await roster.click();
      await expect(
        staff.getByRole('row').filter({ hasText: booking.code }).getByText('Đã soát vé'),
      ).toBeVisible();
      await staff.goto('/admin/bookings');
      await expect(staff.getByRole('heading', { name: 'Không có quyền truy cập' })).toBeVisible();
    } finally {
      await staff.close();
    }

    await adminNav(page, 'Đặt vé').click();
    await expect(page.getByRole('combobox', { name: 'Cụm rạp', exact: true })).toBeDisabled();
    await page.getByLabel(/Mã đặt vé/).fill(booking.code);
    await page.getByRole('button', { name: 'Lọc đặt vé' }).click();
    await page.getByRole('link', { name: booking.code, exact: true }).click();
    await expect(page.getByRole('heading', { name: `Đặt vé ${booking.code}` })).toBeVisible();
    await expect(page.getByText('Đã soát vé', { exact: true })).toBeVisible();

    await adminNav(page, 'Báo cáo doanh thu').click();
    await expect(page.getByRole('heading', { name: 'Báo cáo doanh thu' })).toBeVisible();
    const date = vietnamTime(start).slice(0, 10);
    await filterReport(page, movie, date);
    await expect(page.getByRole('heading', { name: 'Doanh thu theo thời gian' })).toBeVisible();
    const records = page.getByRole('region', { name: 'Chi tiết theo suất chiếu' });
    await expect(records.getByRole('cell', { name: movie, exact: true }).first()).toBeVisible();
    await adminNav(page, 'Báo cáo tổng hợp').click();
    await expect(page.getByRole('heading', { name: 'Báo cáo tổng hợp' })).toBeVisible();
    await filterReport(page, movie, date);
    await expect(page.getByRole('heading', { name: 'Phân tích suất chiếu' })).toBeVisible();

    await adminNav(page, 'Suất chiếu').click();
    await page.locator(`a[href="${showtimeURL.pathname}${showtimeURL.search}"]`).click();
    await changeShowtimeStatus(page, 'Đang chiếu');
    await changeShowtimeStatus(page, 'Đã kết thúc');
  } finally {
    await guest.close();
  }
});
