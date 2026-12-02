import { useState } from 'react';
import { Link } from 'react-router';
import type { PaymentTicket } from '../../data/payment';
import { downloadTicketImage } from './download-ticket-image';

export function PaymentResultActions({
  ticket,
  qrImage,
}: {
  ticket: PaymentTicket;
  qrImage: string;
}) {
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');

  async function saveImage() {
    setSaving(true);
    setMessage('');
    try {
      await downloadTicketImage(ticket, qrImage);
      setMessage('Ảnh vé đã sẵn sàng để tải xuống.');
    } catch {
      setMessage('Chưa lưu được ảnh vé. Vui lòng thử lại.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="payment-actions">
      <div className="payment-actions__buttons">
        <button
          className="payment-actions__save"
          type="button"
          onClick={() => void saveImage()}
          disabled={saving}
        >
          <img src="/images/demo/payment/download.svg" width="32" height="32" alt="" />
          {saving ? 'Đang tạo ảnh…' : 'Lưu ảnh'}
        </button>
        <Link className="demo-primary" to="/">
          <img src="/images/demo/payment/home.svg" width="32" height="32" alt="" />
          Trang chủ
        </Link>
      </div>
      <p className="payment-actions__feedback" role="status">
        {message}
      </p>
    </div>
  );
}
