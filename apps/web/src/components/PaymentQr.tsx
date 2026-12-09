import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export function PaymentQr({ value, label }: { value: string; label: string }) {
  const [image, setImage] = useState('');
  useEffect(() => {
    let active = true;
    void QRCode.toDataURL(value, { width: 320, margin: 3, errorCorrectionLevel: 'M' })
      .then((url) => {
        if (active) setImage(url);
      })
      .catch(() => {
        if (active) setImage('');
      });
    return () => {
      active = false;
    };
  }, [value]);
  return image ? (
    <img className="checkout-qr" src={image} width={320} height={320} alt={label} />
  ) : (
    <p role="status">Đang tạo mã QR…</p>
  );
}
