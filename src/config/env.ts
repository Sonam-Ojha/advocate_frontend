/**
 * Typed access to build-time environment variables.
 *
 * Only variables prefixed with VITE_ are exposed to the browser bundle, so
 * nothing secret may ever be placed here. Runtime branding and feature flags
 * are fetched from the API (`GET /api/v1/config`) and merged over these
 * defaults by the BrandingProvider.
 */
function read(key: keyof ImportMetaEnv, fallback: string): string {
  const value = import.meta.env[key]
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback
}

export const env = {
  apiBaseUrl: read('VITE_API_BASE_URL', 'http://localhost:8000').replace(/\/+$/, ''),
  apiVersion: read('VITE_API_VERSION', 'v1'),
  // Phase 15 (D12): no product name in code — the name comes from VITE_APP_NAME or the API's branding.
  appName: read('VITE_APP_NAME', ''),
  companyName: read('VITE_COMPANY_NAME', 'RisoDev'),
  defaultLocale: read('VITE_DEFAULT_LOCALE', 'en'),
} as const

export type AppEnv = typeof env
