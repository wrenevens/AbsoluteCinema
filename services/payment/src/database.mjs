import postgres from 'postgres';
export function connectDatabase(config) {
  return postgres(config.databaseUrl, {
    max: 5,
    prepare: false,
    ssl:
      config.sslMode === 'disable'
        ? false
        : config.sslMode === 'verify-full'
          ? { rejectUnauthorized: true }
          : 'require',
    connect_timeout: 8,
    idle_timeout: 20,
    connection: { application_name: 'absolute-cinema-payment', statement_timeout: 10000 },
    onnotice: () => {},
  });
}
