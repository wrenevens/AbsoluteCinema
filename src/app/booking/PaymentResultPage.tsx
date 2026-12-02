import qrcode from 'qrcode-generator';
import { useLocation } from 'react-router';
import { PaymentResultActions } from '../../components/payment/PaymentResultActions';
import { PaymentStatusHeader } from '../../components/payment/PaymentStatusHeader';
import { TicketMoviePoster } from '../../components/payment/TicketMoviePoster';
import { TicketSummaryCard } from '../../components/payment/TicketSummaryCard';
import { samplePaymentTicket, type PaymentTicket } from '../../data/payment';
import './payment-result.css';

export default function PaymentResultPage() {
  const { state } = useLocation();
  const booking = state as { ticket?: PaymentTicket } | null;
  const ticket = booking?.ticket ?? samplePaymentTicket;
  const qr = qrcode(0, 'M');
  qr.addData(ticket.code, 'Alphanumeric');
  qr.make();
  const qrImage = qr.createDataURL(8);

  return (
    <main className="payment-result" aria-labelledby="payment-result-title">
      <PaymentStatusHeader sample={!booking?.ticket} />
      <div className="payment-result__layout">
        <TicketMoviePoster {...ticket.movie} />
        <TicketSummaryCard key={ticket.code} ticket={ticket} qrImage={qrImage} />
      </div>
      <PaymentResultActions key={ticket.code} ticket={ticket} qrImage={qrImage} />
    </main>
  );
}
