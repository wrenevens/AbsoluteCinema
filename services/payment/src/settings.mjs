import { PaymentError } from './security.mjs';

export function settings(env = process.env) {
  const required = (name) => {
    const value = env[name]?.trim();
    if (!value) throw Error(`Missing ${name}`);
    return value;
  };
  const databaseUrl = required('DATABASE_URL');
  const database = new URL(databaseUrl);
  if (!['postgres:', 'postgresql:'].includes(database.protocol))
    throw Error('DATABASE_URL must be a PostgreSQL URL');
  // Explicitly reject accidentally reusing AP Bank's Supabase database.
  if (/(?:^|\.)(?:supabase\.co|supabase\.com)$/.test(database.hostname))
    throw Error('Payment requires its separate PostgreSQL database, not the bank database');
  const local = env.NODE_ENV !== 'production' && env.PAY_LOCAL === 'true';
  const httpsUrl = (name) => {
    const value = required(name),
      url = new URL(value);
    if (
      url.username ||
      url.password ||
      !['https:', ...(local ? ['http:'] : [])].includes(url.protocol)
    )
      throw Error(`${name} must be an HTTPS URL`);
    return value.replace(/\/+$/, '');
  };
  const jwks = JSON.parse(required('PAY_CORE_JWKS'));
  if (
    !Array.isArray(jwks.keys) ||
    !jwks.keys.length ||
    jwks.keys.some(
      (key) => key.d || key.kty !== 'OKP' || key.crv !== 'Ed25519' || !key.kid || !key.x,
    )
  )
    throw Error('PAY_CORE_JWKS must contain only public Ed25519 keys with key IDs');
  const webhookSecret = required('PAY_CORE_WEBHOOK_SECRET');
  if (webhookSecret.length < 32)
    throw Error('PAY_CORE_WEBHOOK_SECRET requires at least 32 characters');
  const deliveryFlag = env.PAY_CORE_DELIVERY_ENABLED ?? 'true';
  if (!['true', 'false'].includes(deliveryFlag))
    throw Error('PAY_CORE_DELIVERY_ENABLED must be true or false');
  const webhookDeliveryEnabled = deliveryFlag === 'true';
  const webhookUrl =
    webhookDeliveryEnabled || env.PAY_CORE_WEBHOOK_URL?.trim()
      ? httpsUrl('PAY_CORE_WEBHOOK_URL')
      : undefined;
  const workerSecret = env.PAY_WORKER_SECRET?.trim();
  if (workerSecret && workerSecret.length < 32)
    throw Error('PAY_WORKER_SECRET requires at least 32 characters');
  const bankKey = required('PAY_BANK_KEY');
  if (!/^[0-9a-f-]{36}\.[0-9a-f]{64}$/i.test(bankKey))
    throw Error('PAY_BANK_KEY must be an AP Bank merchant integration credential');
  const sslMode = env.DATABASE_SSL_MODE ?? 'require';
  if (!['require', 'verify-full', 'disable'].includes(sslMode) || (sslMode === 'disable' && !local))
    throw Error('DATABASE_SSL_MODE must require TLS outside explicit local development');
  const interval = Number(env.PAY_WORKER_INTERVAL_MS ?? 5000),
    port = Number(env.PORT ?? env.PAYMENT_PORT ?? 3001);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('Invalid PORT');
  if (!Number.isInteger(interval) || interval < 1000 || interval > 60000)
    throw Error('PAY_WORKER_INTERVAL_MS must be 1000–60000');
  return {
    databaseUrl,
    sslMode,
    port,
    interval,
    jwks,
    workerSecret,
    bankKey,
    bankUrl: httpsUrl('PAY_BANK_URL'),
    bankAppUrl: httpsUrl('PAY_BANK_APP_URL'),
    bankPublicKey: required('PAY_BANK_PUBLISHABLE_KEY'),
    webhookUrl,
    webhookDeliveryEnabled,
    webhookSecret,
  };
}

export function publicFailure(status = 503, code = 'SERVICE_UNAVAILABLE') {
  return new PaymentError(
    status,
    code,
    status === 413 ? 'Request body is too large.' : 'Payment service is temporarily unavailable.',
  );
}
