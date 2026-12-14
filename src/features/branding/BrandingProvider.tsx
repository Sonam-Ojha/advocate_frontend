import { useEffect, useMemo, type ReactNode } from 'react'
import { usePublicConfig } from '@/features/system/queries'
import { BrandingContext, defaultBranding, type Branding } from './context'

/**
 * Branding is never hardcoded in components. Build-time defaults come from
 * VITE_* variables; the API (`GET /api/v1/config`) overrides them at runtime
 * so a white-label deployment only needs backend configuration.
 */
export function BrandingProvider({ children }: { children: ReactNode }) {
  const { data } = usePublicConfig()

  const branding = useMemo<Branding>(() => {
    if (!data) return defaultBranding
    return {
      appName: data.branding?.app_name || defaultBranding.appName,
      companyName: data.branding?.company_name || defaultBranding.companyName,
      supportEmail: data.branding?.support_email ?? null,
      websiteUrl: data.branding?.website_url ?? null,
      logoUrl: data.branding?.logo_url ?? null,
    }
  }, [data])

  useEffect(() => {
    if (branding.appName) document.title = branding.appName
  }, [branding.appName])

  return <BrandingContext.Provider value={branding}>{children}</BrandingContext.Provider>
}
