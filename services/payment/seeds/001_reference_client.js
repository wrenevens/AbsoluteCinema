export async function seed(knex) {
  // Reference data only: never reset a payment, outbox or a disabled client.
  await knex
    .withSchema('pay_access')
    .table('client')
    .insert({ id: 'absolute-cinema-core', active: true })
    .onConflict('id')
    .ignore();
}
