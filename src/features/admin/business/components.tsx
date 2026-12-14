import { Download, FlaskConical, Info, Sigma } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import type { DateRange } from './hooks'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Card, CardBody, CardHeader, Input, QueryStates, useToast } from '@/components/ui'
import { formError } from '@/features/auth/formErrors'
import { formatCount, formatPercent, longDate } from './format'
import type { useEngagementReport } from './queries'

export type FigureLabel = 'actual' | 'estimated' | 'recorded' | 'test' | 'reported'

const LABEL_TONE = { actual: 'neutral', estimated: 'warning', recorded: 'primary', test: 'accent', reported: 'neutral' } as const

/** What a figure is: counted from rows, estimated from admin-entered rates, recorded by an admin, test data or reported by a provider. */
export function FigureBadge({ label }: { label: FigureLabel }) {
  const { t } = useTranslation()
  return (
    <Badge tone={LABEL_TONE[label]} icon={label === 'test' ? FlaskConical : label === 'estimated' ? Sigma : undefined} data-testid={`figure-${label}`}>
      {t(`adminBusiness.labels.${label}`)}
    </Badge>
  )
}

/** From / To date inputs of a business page (inside a FilterBar). */
export function DateRangeInputs({ range, invalid, onChange }: { range: DateRange; invalid: boolean; onChange: (field: keyof DateRange, value: string) => void }) {
  const { t } = useTranslation()
  return (
    <>
      <Input label={t('adminBusiness.filters.from')} type="date" value={range.from} max={range.to || undefined} onChange={(e) => onChange('from', e.target.value)} />
      <Input
        label={t('adminBusiness.filters.to')}
        type="date"
        value={range.to}
        min={range.from || undefined}
        onChange={(e) => onChange('to', e.target.value)}
        error={invalid ? t('adminBusiness.filters.invalidRange') : undefined}
      />
    </>
  )
}

/** "1 Dec 2026 – 30 Dec 2026 · Asia/Kolkata" of the range the server used. */
export function RangeNote({ range, children }: { range: { from: string; to: string; timezone: string }; children?: ReactNode }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return (
    <p className="flex flex-wrap items-center gap-2 text-xs text-muted-strong" data-testid="range-note">
      <span>{t('adminBusiness.rangeNote', { from: longDate(range.from, lang), to: longDate(range.to, lang), timezone: range.timezone })}</span>
      {children}
    </p>
  )
}

/** A CSV export button: the API client asks for the password again when the server needs it; failures become a toast. */
export function ExportButton({ onExport, label, testId }: { onExport: () => Promise<void>; label?: string; testId?: string }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      await onExport()
    } catch (error) {
      toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError'), tone: 'danger' })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Button variant="secondary" icon={Download} loading={busy} onClick={() => void run()} data-testid={testId}>
      {label ?? t('adminBusiness.exportCsv')}
    </Button>
  )
}

/** An honest note in place of a figure the platform does not have (e.g. districts are not collected). */
export function NotAvailable({ children, testId }: { children: ReactNode; testId?: string }) {
  return (
    <p className="flex items-start gap-2 rounded-control border border-dashed border-border bg-background p-4 text-sm text-muted-strong" data-testid={testId}>
      <Info size={16} aria-hidden className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  )
}

/** A simple key-figure list inside a card ("label … value"). */
export function FigureList({ items, testId }: { items: [ReactNode, ReactNode][]; testId?: string }) {
  return (
    <dl className="flex flex-col divide-y divide-border" data-testid={testId}>
      {items.map(([label, value], index) => (
        <div key={index} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
          <dt className="min-w-0 basis-full text-muted sm:flex-1 sm:basis-auto">{label}</dt>
          <dd className="font-semibold text-foreground tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

/** Onboarding completion of the users registered in the range (from the engagement report). */
export function OnboardingCard({ query }: { query: ReturnType<typeof useEngagementReport> }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const n = (value: number) => formatCount(value, lang)
  const data = query.data?.onboarding
  return (
    <Card data-testid="onboarding-card">
      <CardHeader title={t('adminBusiness.onboarding.title')} description={t('adminBusiness.onboarding.description')} />
      <CardBody>
        {data ? (
          data.registered === 0 ? (
            <NotAvailable>{t('adminBusiness.onboarding.none')}</NotAvailable>
          ) : (
            <FigureList
              items={[
                [t('adminBusiness.onboarding.rate'), formatPercent(data.completion_rate_percent, lang)],
                [t('adminBusiness.onboarding.completed'), n(data.completed)],
                [t('adminBusiness.onboarding.dismissed'), n(data.dismissed)],
                [t('adminBusiness.onboarding.registered'), n(data.registered)],
              ]}
            />
          )
        ) : (
          <QueryStates inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        )}
      </CardBody>
    </Card>
  )
}
