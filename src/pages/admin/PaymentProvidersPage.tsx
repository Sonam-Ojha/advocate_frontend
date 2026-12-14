import { Globe, KeyRound, Smartphone } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Card, CardBody, CardHeader, PageHeader, QueryStates, Table, type TableColumn } from '@/components/ui'
import { usePaymentLabel } from '@/features/admin/payments/format'
import { usePaymentProviders } from '@/features/admin/payments/queries'
import type { ProviderStatus, ProvidersPayload } from '@/features/admin/payments/types'

/**
 * Super Admin: payment providers (Phase 17 §10, §11; docs/PAYMENT_ARCHITECTURE.md §1–2) — which gateways are configured,
 * available here, sandbox and selected, and the gateway per platform. Keys stay in the server's environment and are never
 * returned or shown. App store billing is not integrated: the apps have no purchase flow. `payments.view`.
 */
export function PaymentProvidersPage() {
  const { t } = useTranslation()
  const query = usePaymentProviders()
  return (
    <div className="flex flex-col gap-6" data-testid="payment-providers">
      <PageHeader title={t('adminPayments.providers.title')} description={t('adminPayments.providers.description')} />
      <Alert tone="info" title={t('adminPayments.providers.keysTitle')}>
        <span className="inline-flex items-start gap-2">
          <KeyRound size={16} aria-hidden className="mt-0.5 shrink-0" />
          {t('adminPayments.providers.keysNotice')}
        </span>
      </Alert>
      {query.data ? (
        <ProvidersView data={query.data} />
      ) : (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </div>
  )
}

function YesNo({ value, yesTone = 'success' }: { value: boolean; yesTone?: 'success' | 'accent' | 'primary' }) {
  const { t } = useTranslation()
  return <Badge tone={value ? yesTone : 'neutral'}>{t(value ? 'adminPayments.yes' : 'adminPayments.no')}</Badge>
}

function ProvidersView({ data }: { data: ProvidersPayload }) {
  const { t } = useTranslation()
  const label = usePaymentLabel()
  const columns: TableColumn<ProviderStatus>[] = [
    {
      key: 'provider',
      header: t('adminPayments.table.provider'),
      cell: (row) => (
        <div className="min-w-32">
          <p className="font-medium text-foreground">{label('gateways', row.key)}</p>
          <p className="text-xs text-muted">{t(`adminPayments.providers.about.${row.key}`, { defaultValue: '' })}</p>
        </div>
      ),
    },
    { key: 'configured', header: t('adminPayments.providers.configured'), cell: (row) => <YesNo value={row.configured} /> },
    { key: 'available', header: t('adminPayments.providers.available'), cell: (row) => <YesNo value={row.available} /> },
    { key: 'sandbox', header: t('adminPayments.providers.sandbox'), cell: (row) => <YesNo value={row.sandbox} yesTone="accent" /> },
    { key: 'selected', header: t('adminPayments.providers.selected'), cell: (row) => <YesNo value={row.selected} yesTone="primary" /> },
  ]
  const selected = data.providers.find((provider) => provider.selected)
  const platforms: { key: 'web' | 'android' | 'ios'; icon: typeof Globe; note: ReactNode }[] = [
    { key: 'web', icon: Globe, note: data.platforms.web === 'none' ? t('adminPayments.providers.webNone') : t('adminPayments.providers.webNote') },
    { key: 'android', icon: Smartphone, note: t('adminPayments.providers.storeNote') },
    { key: 'ios', icon: Smartphone, note: t('adminPayments.providers.storeNote') },
  ]

  return (
    <>
      {!selected ? <Alert tone="warning">{t('adminPayments.providers.noneSelected')}</Alert> : null}
      {selected?.sandbox ? <Alert tone="info">{t('adminPayments.providers.sandboxSelected')}</Alert> : null}
      <Table<ProviderStatus> caption={t('adminPayments.providers.tableCaption')} columns={columns} rows={data.providers} rowKey={(row) => row.key} />
      <Card role="region" aria-labelledby="platforms-heading">
        <CardHeader id="platforms-heading" title={t('adminPayments.providers.platformsTitle')} description={t('adminPayments.providers.platformsHelp')} />
        <CardBody>
          <ul className="grid grid-cols-1 gap-4 md:grid-cols-3" data-testid="provider-platforms">
            {platforms.map(({ key, icon: Icon, note }) => (
              <li key={key} className="flex flex-col gap-2 rounded-control border border-border p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <Icon size={16} aria-hidden className="text-muted" />
                  {label('platforms', key)}
                </p>
                <p className="text-sm text-foreground">
                  {t('adminPayments.providers.gatewayFor')}: <span className="font-medium">{label('gateways', data.platforms[key])}</span>
                </p>
                {key !== 'web' ? <Badge tone="warning">{label('storeBilling', data.store_billing[key])}</Badge> : null}
                <p className="text-xs text-muted">{note}</p>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>
      <Alert tone="warning" title={t('adminPayments.providers.storeTitle')}>
        {t('adminPayments.providers.storeNotice')}
      </Alert>
      <p className="text-xs text-muted-strong" data-testid="replay-window">
        {t('adminPayments.providers.replayWindow', { count: data.webhook_replay_window_minutes })}
      </p>
    </>
  )
}
