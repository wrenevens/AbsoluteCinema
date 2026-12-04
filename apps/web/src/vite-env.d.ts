/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `http` hydrates the admin dataset from the Core API; anything else uses mock data. */
  readonly VITE_ADMIN_DATA_SOURCE?: 'mock' | 'http';
  /** Base URL of the Core service, including `/api/v1`. */
  readonly VITE_CORE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
