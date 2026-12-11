import type { Knex } from 'knex';
export type Row = Record<string, unknown>;
export interface PaymentDatabase {
  knex?: Knex;
  unsafe<T = Row>(text: string, args?: unknown[]): Promise<T[]>;
  begin<T>(callback: (tx: PaymentDatabase) => Promise<T>): Promise<T>;
  begin<T>(options: string, callback: (tx: PaymentDatabase) => Promise<T>): Promise<T>;
}
export interface BankOutcome extends Row {
  id?: string;
  status: string;
  amount?: string;
  expiresAt?: string;
  journalId?: string;
  attempts?: { id: string; status: string; expiresAt: string }[];
}
export interface PaymentView {
  id: string;
  bookingId: string;
  amount: number;
  currency: 'VND';
  status: 'pending' | 'succeeded' | 'expired' | 'cancelled';
  expiresAt: string;
  createdAt: string;
  cancelRequested: boolean;
  provider: 'ap-bank';
  providerReference: string;
  bank: BankOutcome | null;
  succeededAt: string | null;
  qr?: { payload: string; bankUrl: string } | null;
}
export interface RefundView {
  id: string;
  paymentId: string;
  bookingId: string;
  amount: number;
  currency: 'VND';
  status: 'pending' | 'succeeded';
  createdAt: string;
  succeededAt: string | null;
}
export interface PaymentJob {
  id: string;
  bank_reference: string;
  amount: number;
  description: string;
  expires_at: string;
  cancel_requested: boolean;
  lease_id: string;
}
export interface RefundJob {
  id: string;
  payment_id: string;
  bank_reference: string;
  amount: number;
  lease_id: string;
}
export interface OutboxJob {
  id: string;
  client_id: string;
  type: string;
  created_at: string;
  payload: Row;
  lease_id: string;
}
export type Worker = {
  payments(id?: string): Promise<number>;
  refunds(): Promise<number>;
  events(): Promise<number>;
  run(): Promise<{ payments: number; refunds: number; events: number }>;
};
export interface Scheduler {
  tick(): Promise<void>;
  start(): void;
  stop(): Promise<void>;
}
export interface BankProvider {
  status(payment: Pick<PaymentJob, 'bank_reference'>): Promise<BankOutcome>;
  create(payment: PaymentJob): Promise<BankOutcome>;
  cancel(payment: PaymentJob): Promise<BankOutcome>;
  submit(attempt: string, key: string): Promise<BankOutcome>;
  refund(refund: RefundJob): Promise<BankOutcome>;
  qr(payment: PaymentView): PaymentView;
}
