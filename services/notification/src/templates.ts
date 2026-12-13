import type { SendMailOptions } from 'nodemailer';
import QRCode from 'qrcode';
import { buildCheckInCode } from '../../shared/check-in-code.js';
import { formatTicketQr, seatLabel } from '../../shared/ticket-format.js';
import type { Notification } from '../../shared/notification.schemas.js';
import { emailLayout } from './email-layout.js';
export { escapeHtml } from './email-layout.js';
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
    lines.push(
      input.type === 'email_verification'
        ? 'Chỉ còn một bước để hoàn tất tài khoản của bạn. Nhấn nút bên dưới để xác thực địa chỉ email.'
        : 'Chúng tôi đã nhận được yêu cầu đặt lại mật khẩu. Nhấn nút bên dưới để chọn mật khẩu mới.',
    );
    lines.push(
      `Liên kết hết hạn: ${new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(input.expiresAt))}`,
    );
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
      const { showtimeId, qrToken } = input.data;
      const credential = showtimeId && qrToken ? buildCheckInCode(showtimeId, qrToken) : qrToken;
      attachments.push({
        filename: 've-qr.png',
        content: await QRCode.toBuffer(formatTicketQr(d, credential), { width: 280, margin: 4 }),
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
  const html = emailLayout({
    heading,
    lines,
    button,
    qr: attachments.length
      ? {
          cid: String(attachments[0].cid),
          label: input.type === 'ticket_issued' ? 'MÃ QR VÉ VÀO RẠP' : 'MÃ QR THANH TOÁN',
        }
      : undefined,
    positive: ['ticket_issued', 'refund_completed'].includes(input.type),
    pending: ['refund_requested', 'refund_attention', 'payment_requested'].includes(input.type),
  });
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
