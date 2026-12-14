/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string
  readonly VITE_API_VERSION?: string
  readonly VITE_APP_NAME?: string
  readonly VITE_COMPANY_NAME?: string
  readonly VITE_DEFAULT_LOCALE?: string
  readonly VITE_DEV_PORT?: string
  /** Real-time messaging (Phase 14): Laravel Reverb public app key, host, port and scheme. */
  readonly VITE_REVERB_APP_KEY?: string
  readonly VITE_REVERB_HOST?: string
  readonly VITE_REVERB_PORT?: string
  readonly VITE_REVERB_SCHEME?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
