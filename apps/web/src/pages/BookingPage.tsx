import { AuthPage } from '../components/AuthPage';
import { TicketLookupForm } from '../components/TicketLookupForm';

export function BookingPage({ title }: { title: string }) {
  return (
    <AuthPage title={title}>
      <TicketLookupForm />
    </AuthPage>
  );
}
