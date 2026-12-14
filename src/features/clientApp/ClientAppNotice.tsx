import { ExternalLink, Smartphone } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert } from '@/components/ui'
import { useBranding } from '@/features/branding/context'
import { usePublicConfig } from '@/features/system/queries'

type StoreKey = 'android' | 'ios'

/** A store link from `config.app.versions` (set in the console); https only, otherwise null. */
function storeUrl(versions: Record<string, unknown> | undefined, platform: StoreKey): string | null {
  const entry = versions?.[platform]
  const url = entry && typeof entry === 'object' ? (entry as { store_url?: unknown }).store_url : null
  return typeof url === 'string' && /^https:\/\//i.test(url) ? url : null
}

/**
 * KNOWN_ISSUES #190: the website has no client portal — clients use the mobile app only. This notice says so, with the
 * store links the console has set (none until the app is published), and an optional block for the page's own steps
 * (an invitation, a sign-out button, …).
 */
export function ClientAppNotice({ title, body, children, headingLevel = 'h1' }: { title?: string; body?: string; children?: ReactNode; headingLevel?: 'h1' | 'h2' }) {
  const { t } = useTranslation()
  const { appName } = useBranding()
  const versions = usePublicConfig().data?.app?.versions
  const stores = (['android', 'ios'] as StoreKey[])
    .map((platform) => ({ platform, url: storeUrl(versions, platform) }))
    .filter((store): store is { platform: StoreKey; url: string } => store.url !== null)
  const Heading = headingLevel

  return (
    <div className="flex flex-col gap-4" data-testid="client-app-notice">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-control bg-primary-soft text-primary">
          <Smartphone size={20} aria-hidden />
        </span>
        <div className="min-w-0">
          <Heading className="text-xl font-bold tracking-tight text-foreground">{title ?? t('clientApp.title')}</Heading>
          <p className="mt-1 text-sm text-muted-strong">{body ?? t('clientApp.body', { appName })}</p>
        </div>
      </div>
      {children}
      {stores.length > 0 ? (
        <ul className="flex flex-col gap-2 sm:flex-row" aria-label={t('clientApp.storesLabel')}>
          {stores.map((store) => (
            <li key={store.platform}>
              <a
                href={store.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-control border border-border px-3 py-2 text-sm font-medium text-primary hover:bg-surface-muted"
              >
                <ExternalLink size={16} aria-hidden />
                {t(`clientApp.store.${store.platform}`)}
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <Alert tone="info">{t('clientApp.storesPending')}</Alert>
      )}
    </div>
  )
}
