import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import {
  adminEmail,
  adminPassword,
  apiData,
  buyTicket,
  coreURL,
  login,
  registerCustomer,
} from './fixtures';

test.use({ locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh' });

const save = (page: Page) => page.getByRole('button', { name: 'Lưu thay đổi', exact: true });
const tag = () => randomUUID().slice(0, 8);
const vietnamTime = (time: number) => new Date(time + 7 * 3_600_000).toISOString().slice(0, 16);
const vietnamShowtimeInput = (time: number) => {
  const [date, clock] = vietnamTime(time).split('T');
  return `${date.split('-').reverse().join('/')} ${clock}`;
};
const adminNav = (page: Page, name: string) =>
  page
    .getByRole('navigation', { name: 'Điều hướng quản trị' })
    .getByRole('link', { name, exact: true });
const authorization = (token: string) => ({ Authorization: `Bearer ${token}` });

async function schedule(page: Page, start: number) {
  await page.getByLabel('Bắt đầu (giờ Việt Nam)').fill(vietnamShowtimeInput(start));
  await page
    .getByLabel('Kết thúc (giờ Việt Nam)')
    .fill(vietnamShowtimeInput(start + 3 * 3_600_000));
  await save(page).click();
  await expect(page).toHaveURL(/\/admin\/showtimes\/[\da-f-]+\?cinema=/);
}

async function changeShowtimeStatus(page: Page, status: string) {
  await page.getByRole('button', { name: status, exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page.locator('dd').filter({ hasText: status })).toBeVisible();
}

async function filterReport(page: Page, movie: string, date: string) {
  await page
    .getByRole('combobox', { name: 'Khoảng thời gian', exact: true })
    .selectOption('custom');
  await page.getByRole('combobox', { name: 'Phim', exact: true }).selectOption({ label: movie });
  await page.getByLabel('Từ ngày').fill(date.split('-').reverse().join('/'));
  await page.getByLabel('Đến ngày').fill(date.split('-').reverse().join('/'));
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
  await roomForm.getByRole('button', { name: 'Tạo sơ đồ ghế', exact: true }).click();
  const editor = page.getByTestId('seat-layout-editor');
  const seatMap = editor.getByRole('application', { name: /Sơ đồ ghế/ });
  await expect(editor).toHaveAttribute('data-layout-rows', '3');
  await expect(editor).toHaveAttribute('data-layout-columns', '4');
  await seatMap.press('Enter');
  await editor.getByRole('menuitem', { name: 'Ghế VIP', exact: true }).click();
  await roomForm.getByRole('button', { name: 'Lưu phòng và sơ đồ', exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/rooms$/);

  await page.getByRole('searchbox', { name: 'Tìm kiếm phòng chiếu' }).fill(room);
  await page.getByRole('link', { name: `Chỉnh sửa ${room}`, exact: true }).click();
  await expect(page).toHaveURL(/\/admin\/rooms\/[\da-f-]+$/);
  await expect(editor).toHaveAttribute('data-layout', /"cells":\[\["vip","standard"/);
  await seatMap.press('Enter');
  await editor.getByRole('menuitem', { name: 'Ghế thường', exact: true }).click();
  await page.getByRole('button', { name: 'Lưu sơ đồ', exact: true }).click();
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
  const createMovie = page.getByRole('dialog', { name: 'Thêm phim' });
  await createMovie.getByRole('textbox', { name: 'Ngày khởi chiếu' }).fill('22/12/2026');
  const genrePicker = page.getByRole('dialog', { name: 'Thể loại', exact: true });
  const createGenre = createMovie.getByRole('button', { name: 'Thể loại', exact: true });
  await save(page).click();
  await expect(createMovie.getByRole('alert')).toHaveText('Vui lòng chọn ít nhất một thể loại.');
  await createGenre.click();
  await genrePicker.getByRole('checkbox', { name: updatedGenre, exact: true }).check();
  const genreSearch = genrePicker.getByRole('searchbox', { name: 'Tìm thể loại' });
  await genreSearch.fill('Comedy');
  await expect(genrePicker.getByRole('checkbox', { name: updatedGenre, exact: true })).toHaveCount(
    0,
  );
  await genrePicker.getByRole('checkbox', { name: 'Comedy', exact: true }).check();
  await genrePicker.getByRole('button', { name: 'Xong' }).click();
  await expect(createGenre).toContainText(updatedGenre);
  await expect(createGenre).toContainText('Comedy');
  await save(page).click();
  await expect(page.getByRole('dialog', { name: 'Thêm phim' })).toBeHidden();
  await expect(page).toHaveURL(/\/admin\/movies$/);
  await page.getByRole('searchbox', { name: 'Tìm kiếm phim' }).fill(movie);
  await page.getByRole('link', { name: `Xem chi tiết ${movie}`, exact: true }).click();
  await page.getByRole('button', { name: 'Chỉnh sửa', exact: true }).click();
  const editMovie = page.getByRole('dialog', { name: 'Chỉnh sửa phim' });
  await expect(editMovie.getByLabel('Tên phim')).toHaveValue(movie);
  await expect(editMovie.getByRole('textbox', { name: 'Ngày khởi chiếu' })).toHaveValue(
    '22/12/2026',
  );
  const editGenrePicker = editMovie.getByRole('button', { name: 'Thể loại', exact: true });
  await editGenrePicker.press('Enter');
  await expect(
    genrePicker.getByRole('checkbox', { name: updatedGenre, exact: true }),
  ).toBeChecked();
  const comedy = genrePicker.getByRole('checkbox', { name: 'Comedy', exact: true });
  await expect(comedy).toBeChecked();
  await comedy.press('Space');
  await expect(comedy).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(genrePicker).toBeHidden();
  await expect(editGenrePicker).toBeFocused();
  await editMovie.getByLabel('Đạo diễn').fill('Đạo diễn E2E');
  await save(page).click();
  await expect(editMovie).toBeHidden();
  await expect(page.getByText('Đạo diễn E2E', { exact: true })).toBeVisible();
  await expect(page.getByText(updatedGenre, { exact: true })).toBeVisible();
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
  const screeningDay = vietnamTime(Date.now() + 10 * 86_400_000).slice(0, 10);
  const screeningStart = Date.parse(`${screeningDay}T23:10:00+07:00`);
  const startsAt = page.getByLabel('Bắt đầu (giờ Việt Nam)');
  await startsAt.fill(vietnamShowtimeInput(screeningStart));
  await page
    .getByRole('combobox', { name: 'Cụm rạp', exact: true })
    .selectOption({ label: cinema });
  await expect(startsAt).toHaveValue(vietnamShowtimeInput(screeningStart));
  const followingDay = vietnamTime(screeningStart + 86_400_000).slice(0, 10);
  const [year, month, day] = followingDay.split('-').map(Number);
  await page.getByRole('button', { name: 'Chọn ngày bắt đầu' }).click();
  const calendar = page.getByRole('dialog', { name: 'Chọn ngày bắt đầu' });
  if (Number(screeningDay.slice(0, 4)) !== year) {
    await calendar.getByRole('button', { name: 'Năm sau' }).click();
  }
  await calendar
    .getByRole('button', { name: `${day}, tháng ${month}, năm ${year}`, exact: true })
    .click();
  const startTime = page.getByRole('dialog', { name: 'Chọn giờ và phút' });
  await startTime
    .getByRole('listbox', { name: 'Giờ', exact: true })
    .getByRole('option', { name: '23', exact: true })
    .click();
  await startTime
    .getByRole('listbox', { name: 'Phút', exact: true })
    .getByRole('option', { name: '10', exact: true })
    .click();
  await startTime.getByRole('button', { name: 'Xác nhận giờ' }).click();
  await expect(startsAt).toHaveValue(vietnamShowtimeInput(screeningStart + 86_400_000));
  await page.getByRole('combobox', { name: /^Phòng chiếu/ }).selectOption({ label: room });
  await page.getByRole('combobox', { name: /^Phim/ }).selectOption({ label: movie });
  const endsAt = page.getByLabel('Kết thúc (giờ Việt Nam)');
  await expect(endsAt).toHaveValue(
    vietnamShowtimeInput(screeningStart + 86_400_000 + 105 * 60_000),
  );
  await startsAt.fill('22/12/2026 23:10');
  await expect(endsAt).toHaveValue('23/12/2026 00:55');
  await endsAt.fill('22/12/2026 12:10');
  await save(page).click();
  await expect(endsAt).toHaveAccessibleDescription('Giờ kết thúc phải sau giờ bắt đầu.');
  await startsAt.fill('22/12/2026 23:15');
  await expect(endsAt).toHaveValue('23/12/2026 01:00');
  await startsAt.fill('31/02/2027 23:10');
  await save(page).click();
  await expect(startsAt).toHaveAccessibleDescription(
    'Nhập ngày giờ bắt đầu theo dd/MM/yyyy HH:mm.',
  );
  await schedule(page, screeningStart);
  await expect(page.getByRole('heading', { name: movie, exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Chỉnh sửa', exact: true }).click();
  await expect(endsAt).toHaveValue(vietnamShowtimeInput(screeningStart + 3 * 3_600_000));
  const editedStart = screeningStart + 5 * 60_000;
  await startsAt.fill(vietnamShowtimeInput(editedStart));
  await expect(endsAt).toHaveValue(vietnamShowtimeInput(editedStart + 105 * 60_000));
  await save(page).click();
  await expect(page).toHaveURL(/\/admin\/showtimes\/[\da-f-]+\?cinema=/);
  await changeShowtimeStatus(page, 'Đã lên lịch');
  await changeShowtimeStatus(page, 'Đang mở bán');
});

test('manager opens sales, staff checks in an attendee and manager completes the screening', async ({
  page,
  browser,
  request,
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
  const movieSelect = page.getByRole('combobox', { name: /^Phim/ });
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
    const ticketImage = await guest.locator('.booking-ticket__qr svg').screenshot();
    const staff = await browser.newPage();
    const secondStaff = await browser.newPage();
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
      await expect(screening).toHaveValue('');
      const legacyQr = `abscinema:check-in:${showtime}:${booking.qrToken}`;
      const colleague = await registerCustomer(secondStaff, request);
      const { accessToken: adminToken } = await apiData<{ accessToken: string }>(
        await request.post(`${coreURL}/auth/login`, {
          data: { email: adminEmail, password: adminPassword },
        }),
      );
      await apiData(
        await request.put(`${coreURL}/users/${colleague.id}/role`, {
          headers: authorization(adminToken),
          data: { role: 'staff', cinemaId: cinema },
        }),
      );
      await login(secondStaff, '/admin/check-in', colleague.email, colleague.password);
      await secondStaff
        .getByRole('combobox', { name: 'Suất chiếu', exact: true })
        .selectOption(showtime);
      const operators = [staff, secondStaff];
      await secondStaff.getByLabel('Nội dung QR').fill(legacyQr);
      const waitForScan = (operator: Page) =>
        operator.waitForResponse(
          (candidate) =>
            candidate.request().method() === 'POST' &&
            candidate.url() === `${coreURL}/cinemas/${cinema}/showtimes/${showtime}/check-in`,
        );
      const scans = await Promise.all(
        operators.map(async (operator) => {
          const response = waitForScan(operator);
          if (operator === staff) {
            await operator.evaluate((base64) => {
              const bytes = Uint8Array.from(atob(base64), (byte) => byte.charCodeAt(0));
              const clipboardData = new DataTransfer();
              clipboardData.items.add(new File([bytes], 'ticket.png', { type: 'image/png' }));
              document.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true }));
            }, ticketImage.toString('base64'));
          } else {
            await operator.getByRole('button', { name: 'Xác nhận soát vé' }).click();
          }
          return apiData<{ alreadyCheckedIn: boolean; checkedInAt: string; bookingId: string }>(
            await response,
          );
        }),
      );
      expect(scans.map(({ alreadyCheckedIn }) => alreadyCheckedIn).sort()).toEqual([false, true]);
      expect(scans.map(({ bookingId }) => bookingId)).toEqual([
        booking.bookingId,
        booking.bookingId,
      ]);
      expect(scans[0].checkedInAt).toBe(scans[1].checkedInAt);
      await Promise.all(
        operators.map((operator, index) =>
          expect(
            operator.getByText(
              scans[index].alreadyCheckedIn ? /Vé đã được soát trước đó/ : /Soát vé thành công/,
            ),
          ).toBeVisible(),
        ),
      );
      const repeatedScan = waitForScan(staff);
      await staff.getByLabel('Ảnh mã QR').setInputFiles({
        name: 'ticket.png',
        mimeType: 'image/png',
        buffer: ticketImage,
      });
      expect(await apiData(await repeatedScan)).toMatchObject({
        alreadyCheckedIn: true,
        checkedInAt: scans[0].checkedInAt,
      });
      const roster = staff.getByRole('main').getByRole('link', { name: 'Danh sách vé' });
      await expect(screening).toHaveValue('');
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
      await Promise.all([staff.close(), secondStaff.close()]);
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

test('an admin and a manager cannot schedule overlapping drafts concurrently', async ({
  page,
  browser,
  request,
}) => {
  const admin = authorization(await login(page, '/admin', adminEmail, adminPassword));
  const managerPage = await browser.newPage();
  try {
    const manager = authorization(
      await login(managerPage, '/admin/showtimes/create', 'manager@cinema.local'),
    );
    const cinema = await managerPage
      .getByRole('combobox', { name: 'Cụm rạp', exact: true })
      .inputValue();
    const room = managerPage.getByRole('combobox', { name: /^Phòng chiếu/ });
    const movie = managerPage.getByRole('combobox', { name: /^Phim/ });
    await room.selectOption({ index: 1 });
    await movie.selectOption({ index: 1 });
    const collection = `${coreURL}/cinemas/${cinema}/showtimes`;
    const existing = await apiData<{ auditoriumId: string; endsAt: string }[]>(
      await request.get(collection, { headers: admin, params: { limit: 100 } }),
    );
    const auditoriumId = await room.inputValue();
    const start = new Date(
      Math.max(
        Date.now() + 40 * 86_400_000,
        ...existing
          .filter((item) => item.auditoriumId === auditoriumId)
          .map(({ endsAt }) => Date.parse(endsAt) + 3_600_000),
      ),
    );
    const scheduleInput = {
      auditoriumId,
      movieId: await movie.inputValue(),
      format: '2D',
      startsAt: start.toISOString(),
      endsAt: new Date(start.getTime() + 30 * 60_000).toISOString(),
    };
    const actors = [admin, manager];
    const drafts = await Promise.all(
      actors.map(async (headers) =>
        apiData<{ id: string }>(
          await request.post(collection, { headers, data: scheduleInput }),
          201,
        ),
      ),
    );
    const results = await Promise.all(
      drafts.map(({ id }, index) =>
        request.patch(`${collection}/${id}/status`, {
          headers: actors[index],
          data: { status: 'scheduled' },
        }),
      ),
    );
    expect(results.map((response) => response.status()).sort()).toEqual([200, 409]);
    const conflict = results.find((response) => response.status() === 409)!;
    expect((await conflict.json()).error.code).toBe('SHOWTIME_OVERLAP');
    const saved = await apiData<{ id: string; status: string }[]>(
      await request.get(collection, { headers: admin, params: { limit: 100 } }),
    );
    expect(
      saved
        .filter(({ id }) => drafts.some((draft) => draft.id === id))
        .map(({ status }) => status)
        .sort(),
    ).toEqual(['draft', 'scheduled']);
  } finally {
    await managerPage.close();
  }
});

test('changing a manager’s cinema blocks saving a form left open for the previous cinema', async ({
  page,
  browser,
  request,
}) => {
  test.setTimeout(60_000);
  const account = await registerCustomer(page, request);
  const admin = authorization(await login(page, '/admin', adminEmail, adminPassword));
  const cinemas = await apiData<{ id: string; name: string }[]>(
    await request.get(`${coreURL}/cinemas`),
  );
  const original = cinemas.find(({ name }) => name === 'Cinema Central')!;
  const other = cinemas.find(({ id }) => id !== original.id)!;
  const assignCinema = (cinemaId: string) =>
    request.put(`${coreURL}/users/${account.id}/role`, {
      headers: admin,
      data: { role: 'manager', cinemaId },
    });
  await apiData(await assignCinema(original.id));

  const managerPage = await browser.newPage();
  try {
    await login(managerPage, '/admin/showtimes/create', account.email, account.password);
    await managerPage.getByRole('combobox', { name: /^Phòng chiếu/ }).selectOption({ index: 1 });
    await managerPage.getByRole('combobox', { name: /^Phim/ }).selectOption({ index: 1 });
    const start = Date.now() + 35 * 86_400_000;
    await schedule(managerPage, start);
    const detail = new URL(managerPage.url());
    const showtimeId = detail.pathname.split('/').at(-1)!;
    const collection = `${coreURL}/cinemas/${original.id}/showtimes`;
    await managerPage.goto(`${detail.pathname}/edit${detail.search}`);
    const endsAt = managerPage.getByLabel('Kết thúc (giờ Việt Nam)');
    await expect(endsAt).toHaveValue(vietnamShowtimeInput(start + 3 * 3_600_000));
    await endsAt.fill(vietnamShowtimeInput(start + 4 * 3_600_000));

    await apiData(await assignCinema(other.id));
    const update = managerPage.waitForResponse(
      (response) =>
        response.request().method() === 'PUT' && response.url() === `${collection}/${showtimeId}`,
    );
    await save(managerPage).click();
    expect((await update).status()).toBe(404);
    await expect(managerPage.getByRole('alert')).toBeVisible();
    await expect(endsAt).toHaveValue(vietnamShowtimeInput(start + 4 * 3_600_000));
    const saved = await apiData<{ id: string; endsAt: string }[]>(
      await request.get(collection, { headers: admin, params: { limit: 100 } }),
    );
    expect(saved.find(({ id }) => id === showtimeId)).toMatchObject({
      endsAt: new Date(Math.floor(start / 60_000) * 60_000 + 3 * 3_600_000).toISOString(),
    });
  } finally {
    await managerPage.close();
  }
});

test('admin validates cancellation policy and reloads the saved values', async ({
  page,
  request,
}) => {
  const headers = authorization(await login(page, '/admin/settings', adminEmail, adminPassword));
  const endpoint = `${coreURL}/admin/booking-policy`;
  const original = await apiData<{ refundPercent: number }>(
    await request.get(endpoint, { headers }),
  );
  const refund = page.getByRole('spinbutton', { name: 'Tỉ lệ hoàn tiền (%)' });
  const submit = page.getByRole('button', { name: 'Lưu chính sách hủy vé' });
  await expect(refund).toHaveValue(String(original.refundPercent));
  await refund.fill('101');
  await submit.click();
  await expect(refund).toHaveAccessibleDescription(
    'Nhập tỉ lệ hoàn tiền từ 0 đến 100 theo số nguyên.',
  );

  const updated = original.refundPercent === 25 ? 50 : 25;
  try {
    const saved = page.waitForResponse(
      (response) => response.url() === endpoint && response.request().method() === 'PUT',
    );
    await refund.fill(String(updated));
    await submit.click();
    expect((await saved).status()).toBe(200);
    await page.reload();
    await expect(refund).toHaveValue(String(updated));
  } finally {
    await apiData(await request.put(endpoint, { headers, data: original }));
  }
});
