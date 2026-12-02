import { useRef, useState } from 'react';

export function BookingCodeBox({ code, qrImage }: { code: string; qrImage: string }) {
  const [copyMessage, setCopyMessage] = useState('');
  const codeElement = useRef<HTMLParagraphElement>(null);

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopyMessage('Đã sao chép mã vé.');
    } catch {
      const selection = window.getSelection();
      if (selection && codeElement.current) {
        const range = document.createRange();
        range.selectNodeContents(codeElement.current);
        selection.removeAllRanges();
        selection.addRange(range);
      }
      setCopyMessage('Bạn có thể sao chép mã vé bằng lệnh sao chép của trình duyệt.');
    }
  }

  return (
    <>
      <div className="booking-code">
        <h2>Mã vé</h2>
        <p className="booking-code__value" ref={codeElement}>
          {code}
        </p>
        <button className="booking-code__copy" type="button" onClick={() => void copyCode()}>
          Sao chép mã vé
        </button>
        <p className="booking-code__feedback" role="status">
          {copyMessage}
        </p>
      </div>
      <img className="booking-code__qr" src={qrImage} alt={`Mã QR của vé ${code}`} />
    </>
  );
}
