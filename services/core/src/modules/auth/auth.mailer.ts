import nodemailer from 'nodemailer';

/**
 * Delivery of authentication emails.
 *
 * Notification's `/notifications/email` contract is still a draft
 * (docs/api/notification-api.md), so Core sends these two transactional
 * emails over SMTP (Mailpit in development). Swap this implementation for a
 * Notification client once that contract is frozen; callers do not change.
 */
export type AuthMailer = {
  sendEmailVerification(to: string, link: string): Promise<void>;
  sendPasswordReset(to: string, link: string): Promise<void>;
};

export type SmtpMailerOptions = {
  host: string;
  port: number;
  from: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function createSmtpAuthMailer(options: SmtpMailerOptions): AuthMailer {
  const transport = nodemailer.createTransport({
    host: options.host,
    port: options.port,
    secure: false,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });

  async function send(to: string, subject: string, intro: string, link: string): Promise<void> {
    const safeLink = escapeHtml(link);
    await transport.sendMail({
      from: options.from,
      to,
      subject,
      text: `${intro}\n\n${link}\n\nNếu bạn không yêu cầu, hãy bỏ qua email này.`,
      html: `<p>${escapeHtml(intro)}</p><p><a href="${safeLink}">${safeLink}</a></p><p>Nếu bạn không yêu cầu, hãy bỏ qua email này.</p>`,
    });
  }

  return {
    sendEmailVerification: (to, link) =>
      send(to, 'Xác thực email', 'Nhấn vào liên kết sau để xác thực email của bạn:', link),
    sendPasswordReset: (to, link) =>
      send(to, 'Đặt lại mật khẩu', 'Nhấn vào liên kết sau để đặt lại mật khẩu:', link),
  };
}
