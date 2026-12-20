/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the Core service, including `/api/v1`. */
  readonly VITE_CORE_API_URL?: string;
  /** Optional separate Core WebSocket base URL, including `/api/v1`. */
  readonly VITE_CORE_WS_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
