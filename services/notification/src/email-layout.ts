export const escapeHtml = (s: string) =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );

export function emailLayout(input: {
  heading: string;
  lines: string[];
  button?: { text: string; url: string };
  qr?: { cid: string; label: string };
  positive: boolean;
  pending: boolean;
}) {
  const { heading, lines, button, qr } = input;
  const accent = input.positive ? '#16734b' : input.pending ? '#9a5b0a' : '#2459df';
  const badge = input.positive ? 'ĐÃ XÁC NHẬN' : input.pending ? 'ĐANG XỬ LÝ' : 'THÔNG BÁO';
  const rows = lines
    .slice(1)
    .map((line) => {
      const colon = line.indexOf(': ');
      if (colon > 0 && colon < 16)
        return `<tr><td style="padding:12px 0;color:#657086;font-size:13px;border-bottom:1px solid #e8edf5;vertical-align:top;width:105px">${escapeHtml(line.slice(0, colon))}</td><td style="padding:12px 0 12px 16px;color:#17233b;font-size:15px;font-weight:600;border-bottom:1px solid #e8edf5;overflow-wrap:anywhere">${escapeHtml(line.slice(colon + 2))}</td></tr>`;
      return `<tr><td colspan="2" style="padding:16px 0;color:#566177;font-size:15px;line-height:1.7">${escapeHtml(line)}</td></tr>`;
    })
    .join('');
  const action = button
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0"><tr><td bgcolor="#2459df" style="border-radius:9px;text-align:center"><a href="${escapeHtml(button.url)}" style="display:inline-block;padding:16px 26px;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px">${escapeHtml(button.text)} &rarr;</a></td></tr></table><p style="font-size:12px;line-height:1.7;color:#657086">Nếu nút không hoạt động, sao chép liên kết này vào trình duyệt:<br><a href="${escapeHtml(button.url)}" style="color:#2459df;word-break:break-all">${escapeHtml(button.url)}</a></p>`
    : '';
  const qrBlock = qr
    ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:24px 0;background:#f4f7fc;border:1px solid #e3eaf6;border-radius:12px"><tr><td align="center" style="padding:24px 12px"><p style="margin:0 0 14px;font-size:12px;font-weight:700;letter-spacing:2px;color:#53627c">${escapeHtml(qr.label)}</p><img src="cid:${qr.cid}" alt="${escapeHtml(qr.label)}" width="240" height="240" style="display:block;width:240px;max-width:100%;height:auto;border:0;background:#fff;border-radius:8px"></td></tr></table>`
    : '';
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(heading)}</title></head><body style="margin:0;padding:0;background:#edf2fa;font-family:Arial,Helvetica,sans-serif"><div style="display:none;max-height:0;overflow:hidden;opacity:0">${escapeHtml(heading)} · AbsoluteCinema</div><table role="presentation" width="100%" cellspacing="0" cellpadding="0" bgcolor="#edf2fa"><tr><td align="center" style="padding:32px 12px"><table role="presentation" width="600" cellspacing="0" cellpadding="0" style="width:100%;max-width:600px"><tr><td style="padding:0 8px 20px;color:#17233b;font-size:23px;font-weight:800;letter-spacing:-1px">Absolute<span style="color:#2459df">Cinema</span><div style="font-size:10px;letter-spacing:3px;color:#69768c;font-weight:600;margin-top:7px">HẸN BẠN TẠI RẠP</div></td></tr><tr><td bgcolor="#ffffff" style="border:1px solid #dee6f2;border-top:5px solid ${accent};border-radius:12px;padding:32px 26px"><p style="margin:0 0 14px;color:${accent};font-size:10px;letter-spacing:2px;font-weight:800">${badge}</p><h1 style="margin:0 0 20px;color:#17233b;font-size:28px;line-height:1.3;letter-spacing:-.6px">${escapeHtml(heading)}</h1><table role="presentation" width="100%" cellspacing="0" cellpadding="0">${rows}</table>${qrBlock}${action}<p style="margin:24px 0 0;padding-top:20px;border-top:1px solid #e8edf5;font-size:12px;line-height:1.7;color:#69768c">Để bảo vệ tài khoản, không chia sẻ liên kết xác thực hoặc mã QR vé với người khác.</p></td></tr><tr><td align="center" style="padding:22px 16px;font-size:11px;line-height:1.8;color:#748096">Email tự động từ dự án học tập AbsoluteCinema.<br>Đặt vé và thanh toán trong dự án là tình huống minh họa.<br>Cần hỗ trợ? <a href="mailto:apbank1706@gmail.com" style="color:#526787">apbank1706@gmail.com</a></td></tr></table></td></tr></table></body></html>`;
}
