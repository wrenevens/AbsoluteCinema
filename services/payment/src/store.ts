import type { PaymentDatabase, PaymentView } from './models.js';
export class PaymentStore {
  constructor(
    private apiSql: PaymentDatabase,
    private workerSql: PaymentDatabase,
  ) {}
  async dispatch<T = PaymentView>(client: string, command: string, input: object = {}): Promise<T> {
    const rows = await this.apiSql.unsafe<{ value: T }>(
      'select pay_api.dispatch($1,$2,$3::text::jsonb) as value',
      [client, command, JSON.stringify(input)],
    );
    return rows[0].value;
  }
  async worker<T = unknown>(command: string, input: object = {}): Promise<T> {
    const rows = await this.workerSql.unsafe<{ value: T }>(
      'select pay_api.worker($1,$2::text::jsonb) as value',
      [command, JSON.stringify(input)],
    );
    return rows[0].value;
  }
}
