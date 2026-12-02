export function PaymentStatusHeader({ sample }: { sample: boolean }) {
  return (
    <header className="payment-status">
      <img src="/images/demo/payment/success.svg" width="90" height="90" alt="" />
      <div>
        <h1 id="payment-result-title">Mua vé thành công</h1>
        {sample && <p>Vé mẫu</p>}
      </div>
    </header>
  );
}
