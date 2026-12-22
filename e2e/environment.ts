export const useComposeWeb = process.env.E2E_COMPOSE_WEB === '1';
export const webPort =
  process.env.E2E_WEB_PORT ?? (process.env.CI || useComposeWeb ? '5173' : '5174');
export const baseURL = `http://localhost:${webPort}`;

export const localCorePort = Number(process.env.E2E_CORE_PORT ?? '3300');
export const coreURL = useComposeWeb
  ? `${baseURL}/api/v1`
  : process.env.CI
    ? (process.env.VITE_CORE_API_URL ?? 'http://localhost:3000/api/v1')
    : `http://localhost:${localCorePort}/api/v1`;
