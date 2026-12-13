import { expect, it } from 'vitest';
import { emailLayout } from '../src/email-layout.js';
it('escapes values and provides a visible fallback link with email-compatible layout', () => {
  const html = emailLayout({
    heading: '<Example>',
    lines: ['Title', 'Phim: <script>bad</script>'],
    button: { text: 'Verify', url: 'https://example.test/?a=1&b=2' },
    positive: false,
    pending: false,
  });
  expect(html).toContain('role="presentation"');
  expect(html).not.toContain('<script>');
  expect(html).toContain('&lt;Example&gt;');
  expect(html.match(/https:\/\/example.test\/\?a=1&amp;b=2/g)).toHaveLength(3);
  expect(html).toContain('max-width:600px');
});
it('keeps pending refunds distinct from confirmed outcomes and QR types labeled', () => {
  const base = { heading: 'Refund', lines: ['Refund'], positive: false, pending: true };
  expect(emailLayout(base)).toContain('ĐANG XỬ LÝ');
  expect(emailLayout(base)).not.toContain('ĐÃ XÁC NHẬN');
  expect(emailLayout({ ...base, positive: true, pending: false })).toContain('ĐÃ XÁC NHẬN');
  expect(emailLayout({ ...base, qr: { cid: 'payment-qr', label: 'MÃ QR THANH TOÁN' } })).toContain(
    'alt="MÃ QR THANH TOÁN"',
  );
});
