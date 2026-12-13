import type { SendMailOptions } from 'nodemailer';
import QRCode from 'qrcode';
import { formatTicketQr, seatLabel } from '../../shared/ticket-format.js';
import type { Notification } from '../../shared/notification.schemas.js';

export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
const labels = {
  email_verification: 'Xác thực email',
  password_reset: 'Đặt lại mật khẩu',
  payment_requested: 'Yêu cầu thanh toán',
  ticket_issued: 'Thanh toán thành công — Vé điện tử',
  payment_expired: 'Thanh toán đã hết hạn',
  booking_cancelled: 'Đặt vé đã được hủy',
  refund_requested: 'Đã tiếp nhận yêu cầu hoàn tiền',
  refund_completed: 'Hoàn tiền thành công',
  refund_attention: 'Yêu cầu hoàn tiền đang được xử lý',
};
export async function renderNotification(
  input: Notification,
  from: string,
): Promise<SendMailOptions> {
  const heading = labels[input.type];
  const lines = [heading];
  let button: { text: string; url: string } | undefined;
  const attachments: NonNullable<SendMailOptions['attachments']> = [];
  if (input.type === 'email_verification' || input.type === 'password_reset') {
    button = {
      text: input.type === 'email_verification' ? 'Xác thực email' : 'Đặt lại mật khẩu',
      url: input.data.link,
    };
    lines.push('Nếu bạn không yêu cầu, hãy bỏ qua email này.');
  } else {
    const d = input.data;
    lines.push(
      `Mã đặt vé: ${d.bookingCode}`,
      `Phim: ${d.movieTitle}`,
      `Rạp: ${d.cinemaName} · ${d.auditoriumName}`,
      `Suất chiếu: ${new Intl.DateTimeFormat('vi-VN', { dateStyle: 'full', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(d.startsAt))}`,
      `Ghế: ${d.seats.map((s) => seatLabel(s.rowNo, s.colNo)).join(', ')}`,
      `Số tiền: ${new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(d.amount)}`,
    );
    if (input.type === 'payment_requested') {
      button = { text: 'Thanh toán tại AP Bank', url: d.bankUrl! };
      lines.push('Đây là yêu cầu thanh toán, chưa phải vé vào rạp.');
      attachments.push({
        filename: 'thanh-toan.png',
        content: await QRCode.toBuffer(d.bankUrl!, { width: 280, margin: 4 }),
        cid: 'payment-qr',
        contentType: 'image/png',
      });
    } else if (input.type === 'ticket_issued') {
      lines.push('Thanh toán đã được xác nhận. Xuất trình mã QR vé khi vào rạp.');
      attachments.push({
        filename: 've-qr.png',
        content: await QRCode.toBuffer(formatTicketQr(d, d.qrToken), { width: 280, margin: 4 }),
        cid: 'ticket-qr',
        contentType: 'image/png',
      });
    } else if (input.type === 'refund_requested')
      lines.push('Yêu cầu đã được ghi nhận. Tiền chưa được xác nhận hoàn về tài khoản.');
    else if (input.type === 'refund_completed')
      lines.push('AP Bank đã xác nhận hoàn tiền về tài khoản thanh toán ban đầu.');
    else if (input.type === 'refund_attention')
      lines.push(
        'Việc hoàn tiền đang mất nhiều thời gian hơn dự kiến. Chúng tôi tiếp tục xử lý yêu cầu của bạn.',
      );
    else if (input.type === 'booking_cancelled')
      lines.push(
        'Vé đã bị hủy. Nếu có hoàn tiền, chúng tôi sẽ thông báo riêng về tiến trình hoàn tiền.',
      );
  }
  let html = lines.map((s) => `<p>${escapeHtml(s)}</p>`).join('');
  if (button) html += `<p><a href="${escapeHtml(button.url)}">${escapeHtml(button.text)}</a></p>`;
  for (const a of attachments)
    html += `<img src="cid:${a.cid}" alt="${a.cid === 'ticket-qr' ? 'Mã QR vé' : 'Mã QR thanh toán'}" width="280" height="280">`;
  return {
    from,
    to: input.to,
    subject: `Absolute Cinema · ${heading}${'bookingCode' in input.data ? ` · ${input.data.bookingCode}` : ''}`,
    messageId: `<notification.${input.eventId}@absolute-cinema.local>`,
    text: lines.join('\n') + (button ? `\n\n${button.url}` : ''),
    html,
    attachments,
    disableFileAccess: true,
    disableUrlAccess: true,
  };
}
