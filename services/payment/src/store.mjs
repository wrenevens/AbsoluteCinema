export class PaymentStore {
  constructor(apiSql, workerSql) {
    this.apiSql = apiSql;
    this.workerSql = workerSql;
  }
  async dispatch(client, command, input = {}) {
    // Bind serialized JSON as text so postgres.js does not JSON-encode it twice.
    const rows = await this.apiSql.unsafe(
      'select pay_api.dispatch($1,$2,$3::text::jsonb) as value',
      [client, command, JSON.stringify(input)],
    );
    return rows[0].value;
  }
  async worker(command, input = {}) {
    const rows = await this.workerSql.unsafe('select pay_api.worker($1,$2::text::jsonb) as value', [
      command,
      JSON.stringify(input),
    ]);
    return rows[0].value;
  }
}
