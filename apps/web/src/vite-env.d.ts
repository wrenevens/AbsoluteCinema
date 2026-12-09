/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Core service, including `/api/v1`. */
  readonly VITE_CORE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
