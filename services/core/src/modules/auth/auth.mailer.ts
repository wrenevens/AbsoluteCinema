import nodemailer from 'nodemailer';

/**
 * Delivery of authentication emails.
 *
 * Auth code depends on this interface, not a transport. Current implementations:
 * - SMTP (Mailpit in development, real SMTP in production)
 * - Mock (prints verification/reset links to server logs for local dev)
 *
 * Swap in a Notification client once that contract is frozen; callers do not change.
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

export type MockMailerLogger = {
  info: (obj: Record<string, unknown>, msg: string) => void;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function tokenFromLink(link: string): string | null {
  try {
    return new URL(link).searchParams.get('token');
  } catch {
    return null;
  }
}

export function createMockAuthMailer(logger: MockMailerLogger = console): AuthMailer {
  async function log(kind: 'email_verification' | 'password_reset', to: string, link: string) {
    const token = tokenFromLink(link);
    logger.info(
      { kind, to, token, link },
      `[mock-mail] ${kind} token=${token ?? '(missing)'} to=${to}`,
    );
  }

  return {
    sendEmailVerification: (to, link) => log('email_verification', to, link),
    sendPasswordReset: (to, link) => log('password_reset', to, link),
  };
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
