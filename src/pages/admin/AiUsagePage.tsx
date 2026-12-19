import { Activity, BarChart3, Coins, Pencil, Repeat, Save, Search, Users } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, BarChart, Button, Card, CardBody, CardHeader, EmptyState, FilterBar, FormActions, Input, PageHeader, Pagination, SearchField, SegmentedControl, StatCard, Table, useToast, type TableColumn, useFilterPanel } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { UserUsagePanel } from '@/features/admin/platform/AiExtra'
import { fieldErrors } from '@/features/auth/formErrors'
import { inputNumber, numberInput } from '@/features/ai/adminForm'
import { useAdminAiUsage, useAdminAiUsers, useSaveAdminAiUserLimits } from '@/features/ai/adminQueries'
import { AI_LIMIT_FIELDS, type AdminAiLimits, type AdminAiUsage, type AdminAiUserUsage, type AiLimitField } from '@/features/ai/adminTypes'
import { aiErrorMessage, formatNumber, formatUsd } from '@/features/ai/format'
import { formatDateTime, intlLocale } from '@/features/dashboard/format'
import { QueryState } from '@/features/practice/components'
import { useDebouncedValue } from '@/features/practice/hooks'
import { requestError } from '@/features/tasks/errors'

/** YYYY-MM-DD of a local date. */
function isoDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function lastDays(days: number): { from: string; to: string } {
  const to = new Date()
  const from = new Date(to)
  from.setDate(from.getDate() - (days - 1))
  return { from: isoDate(from), to: isoDate(to) }
}

/** "8 Dec" for a YYYY-MM-DD date (read as a calendar date, no UTC shift). */
function shortDate(date: string, language: string | undefined): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat(intlLocale(language), { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d))
}

/**
 * Super Admin: AI usage (Phase 09) — totals, provider-wise and day-wise
 * figures, errors and user-wise usage with per-user limits. Counts and
 * account data only; conversation text is never available here.
 * Phase 16: one advocate's usage per day with extra allowance (add / withdraw); changes need `ai.edit`.
 */
export function AiUsagePage() {
  const filterPanel = useFilterPanel('ai-usage-page-filters')
  const { t } = useTranslation()
  const [range, setRange] = useState(() => lastDays(30))
  const [applied, setApplied] = useState(range)
  const usage = useAdminAiUsage(applied)
  const invalidRange = range.from !== '' && range.to !== '' && range.from > range.to

  const change = (field: 'from' | 'to') => (event: { target: { value: string } }) => {
    const next = { ...range, [field]: event.target.value }
    setRange(next)
    if (next.from && next.to && next.from <= next.to) setApplied(next)
  }

  return (
    <div className="flex flex-col gap-6" data-testid="admin-ai-usage">
      <PageHeader actions={filterPanel.button} title={t('adminAi.usage.title')} />

      <div className="flex flex-col gap-2">
        {filterPanel.wrap(
          <FilterBar>
            <Input label={t('adminAi.usage.from')} type="date" value={range.from} max={range.to || undefined} onChange={change('from')} />
            <Input label={t('adminAi.usage.to')} type="date" value={range.to} min={range.from || undefined} onChange={change('to')} error={invalidRange ? t('adminAi.usage.invalidRange') : undefined} />
          </FilterBar>
        )}
        <p className="text-xs text-muted-strong">{t('adminAi.usage.noText')}</p>
      </div>

      {!usage.data ? (
        <QueryState skeleton="dashboard" isPending={usage.isPending} isError={usage.isError} error={usage.error} onRetry={() => void usage.refetch()} />
      ) : (
        <UsageSummary data={usage.data} />
      )}

      <UsersCard range={applied} />
    </div>
  )
}

type ProviderRow = AdminAiUsage['by_provider'][number]

function UsageSummary({ data }: { data: AdminAiUsage }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const n = (value: number) => formatNumber(value, lang)
  const totals = data.totals
  const providerColumns: TableColumn<ProviderRow>[] = [
    { key: 'provider', header: t('adminAi.usage.provider'), cell: (row) => <span className="font-medium whitespace-nowrap">{row.label}</span> },
    { key: 'attempts', header: t('adminAi.usage.attempts'), align: 'right', cell: (row) => n(row.attempts) },
    { key: 'succeeded', header: t('adminAi.usage.succeeded'), align: 'right', cell: (row) => n(row.succeeded) },
    { key: 'failed', header: t('adminAi.usage.failed'), align: 'right', cell: (row) => n(row.failed) },
    { key: 'tokens', header: t('adminAi.usage.tokens'), align: 'right', cell: (row) => n(row.total_tokens) },
    {
      key: 'cost',
      header: t('adminAi.usage.cost'),
      align: 'right',
      cell: (row) => (
        <>
          <span className="block">{formatUsd(row.cost, lang)}</span>
          <span className="block text-xs whitespace-nowrap text-muted">{t(`adminAi.costSource.${row.cost_source ?? 'unknown'}`)}</span>
        </>
      ),
    },
    { key: 'latency', header: t('adminAi.usage.latency'), align: 'right', cell: (row) => (row.avg_latency_ms === null ? '—' : t('adminAi.usage.ms', { value: n(row.avg_latency_ms) })) },
  ]

  return (
    <>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="usage-totals">
        <StatCard
          icon={Activity}
          label={t('adminAi.usage.requests')}
          value={n(totals.requests)}
          footer={t('adminAi.usage.attemptsLine', { succeeded: n(totals.succeeded), failed: n(totals.failed), fallback: n(totals.fallback_attempts) })}
        />
        <StatCard
          icon={Repeat}
          tone="accent"
          label={t('adminAi.usage.tokens')}
          value={n(totals.total_tokens)}
          footer={t('adminAi.usage.tokensLine', { input: n(totals.input_tokens), output: n(totals.output_tokens) })}
        />
        <StatCard icon={Coins} tone="warning" label={t('adminAi.usage.cost')} value={formatUsd(totals.cost, lang)} footer={t('adminAi.usage.costNote')} />
        <StatCard icon={Users} tone="success" label={t('adminAi.usage.users')} value={n(totals.users)} />
      </div>

      <DayChart days={data.by_day} />

      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section aria-labelledby="usage-providers-heading" className="flex min-w-0 flex-col gap-3">
          <h2 id="usage-providers-heading" className="text-lg font-semibold text-foreground">
            {t('adminAi.usage.byProvider')}
          </h2>
          <div data-testid="provider-table">
            <Table<ProviderRow>
              caption={t('adminAi.usage.byProvider')}
              columns={providerColumns}
              rows={data.by_provider}
              rowKey={(row) => row.provider}
              empty={{ icon: Activity, title: t('adminAi.usage.empty') }}
            />
          </div>
        </section>

        <div className="flex min-w-0 flex-col gap-6">
          <Card role="region" aria-labelledby="usage-errors-heading">
            <CardHeader id="usage-errors-heading" title={t('adminAi.usage.errors')} />
            <CardBody>
              {data.errors.length === 0 ? (
                <p className="text-sm text-muted">{t('adminAi.usage.noErrors')}</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border" data-testid="usage-errors">
                  {data.errors.map((row) => (
                    <li key={row.error_code} className="flex items-center justify-between gap-3 py-2 text-sm">
                      <span className="min-w-0 text-foreground">{aiErrorMessage(row.error_code, t)}</span>
                      <span className="shrink-0 font-semibold text-foreground">{n(row.total)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>
          {data.by_purpose ? <PurposeCard rows={data.by_purpose} /> : null}
        </div>
      </div>
    </>
  )
}

/** Phase 10: what the requests were for (general chat, case, document, embeddings, connection tests). */
function PurposeCard({ rows }: { rows: NonNullable<AdminAiUsage['by_purpose']> }) {
  const { t, i18n } = useTranslation()
  const n = (value: number) => formatNumber(value, i18n.resolvedLanguage)
  return (
    <Card role="region" aria-labelledby="usage-purpose-heading">
      <CardHeader id="usage-purpose-heading" title={t('adminAi.usage.byPurpose')} />
      <CardBody>
        {rows.length === 0 ? (
          <p className="text-sm text-muted">{t('adminAi.usage.empty')}</p>
        ) : (
          <table className="w-full text-left text-sm" data-testid="purpose-table">
            <caption className="sr-only">{t('adminAi.usage.byPurpose')}</caption>
            <thead className="text-xs tracking-wide text-muted uppercase">
              <tr className="border-b border-border">
                <th scope="col" className="py-2 pr-3 font-semibold">{t('adminAi.usage.purpose')}</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">{t('adminAi.usage.requests')}</th>
                <th scope="col" className="py-2 text-right font-semibold">{t('adminAi.usage.tokens')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {rows.map((row) => (
                <tr key={row.purpose}>
                  <td className="py-2 pr-3 text-foreground">{t(`adminAi.usage.purposes.${row.purpose}`, { defaultValue: row.purpose })}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{n(row.requests)}</td>
                  <td className="py-2 text-right tabular-nums">{n(row.total_tokens)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </CardBody>
    </Card>
  )
}

/** Day-by-day bars (requests or tokens) with the shared chart. */
function DayChart({ days }: { days: AdminAiUsage['by_day'] }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const [metric, setMetric] = useState<'requests' | 'total_tokens'>('requests')
  const max = Math.max(0, ...days.map((day) => day[metric]))
  const label = metric === 'requests' ? t('adminAi.usage.requests') : t('adminAi.usage.tokens')

  return (
    <Card role="region" aria-labelledby="usage-days-heading">
      <CardHeader
        id="usage-days-heading"
        title={t('adminAi.usage.byDay')}
        action={
          <SegmentedControl
            label={t('adminAi.usage.metric')}
            value={metric}
            onChange={setMetric}
            options={[
              { value: 'requests', label: t('adminAi.usage.requests') },
              { value: 'total_tokens', label: t('adminAi.usage.tokens') },
            ]}
            className="w-44 sm:w-56"
          />
        }
      />
      <CardBody>
        {days.length === 0 || max === 0 ? (
          <p className="text-sm text-muted">{t('adminAi.usage.empty')}</p>
        ) : (
          <div className="flex flex-col gap-2" data-testid="usage-chart">
            {/* Phase 15: the shared bar chart; its caption and hidden data table are the text alternative. */}
            <BarChart
              title={t('adminAi.usage.chartLabel', { metric: label, max: formatNumber(max, lang) })}
              hideTitle
              data={days.map((day) => ({ label: shortDate(day.date, lang), value: day[metric] }))}
              format={(value) => formatNumber(Math.round(value), lang)}
            />
            <p className="flex flex-wrap justify-between gap-2 text-xs text-muted">
              <span>
                {shortDate(days[0].date, lang)} – {shortDate(days[days.length - 1].date, lang)}
              </span>
              <span>{t('adminAi.usage.peak', { value: formatNumber(max, lang) })}</span>
            </p>
          </div>
        )}
      </CardBody>
    </Card>
  )
}

const PER_PAGE = 15

function UsersCard({ range }: { range: { from: string; to: string } }) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<string | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)
  const q = useDebouncedValue(search.trim())
  const query = useAdminAiUsers({ ...range, search: q, page, per_page: PER_PAGE })
  const data = query.data

  return (
    <Card role="region" aria-labelledby="usage-users-heading" data-testid="usage-users">
      <CardHeader id="usage-users-heading" title={t('adminAi.users.title')} />
      <CardBody className="flex flex-col gap-4">
        <SearchField
          label={t('adminAi.users.search')}
          showLabel
          value={search}
          onChange={(value) => {
            setSearch(value)
            setPage(1)
          }}
          className="sm:max-w-sm"
        />
        {!data ? (
          <QueryState inline skeleton="list" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : data.items.length === 0 ? (
          <EmptyState icon={Search} title={t('adminAi.users.empty')} as="h3" className="py-6" />
        ) : (
          <ul className="flex flex-col divide-y divide-border" aria-label={t('adminAi.users.title')}>
            {data.items.map((row) => (
              <UserRow
                key={row.user.uuid}
                row={row}
                editing={editing === row.user.uuid}
                onEdit={() => setEditing(row.user.uuid)}
                onClose={() => setEditing(null)}
                viewing={viewing === row.user.uuid}
                onView={() => setViewing(viewing === row.user.uuid ? null : row.user.uuid)}
                onCloseView={() => setViewing(null)}
              />
            ))}
          </ul>
        )}
        {data ? (
          <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} />
        ) : null}
      </CardBody>
    </Card>
  )
}

function limitText(value: number | null, language: string | undefined, noLimit: string): string {
  return value === null ? noLimit : formatNumber(value, language)
}

interface UserRowProps {
  row: AdminAiUserUsage
  editing: boolean
  onEdit: () => void
  onClose: () => void
  viewing: boolean
  onView: () => void
  onCloseView: () => void
}

function UserRow({ row, editing, onEdit, onClose, viewing, onView, onCloseView }: UserRowProps) {
  const { t, i18n } = useTranslation()
  const editable = useAdminAccess().can('ai.edit')
  const lang = i18n.resolvedLanguage
  const noLimit = t('adminAi.limits.noLimit')

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0" data-testid="usage-user">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1.4fr)_auto] md:items-center">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{row.user.name}</p>
          <p className="truncate text-xs text-muted">{[row.user.email, row.user.phone].filter(Boolean).join(' · ')}</p>
        </div>
        <dl className="grid grid-cols-3 gap-2 text-xs md:grid-cols-1 md:gap-0.5">
          <div className="flex flex-col md:flex-row md:gap-1">
            <dt className="text-muted">{t('adminAi.usage.requests')}:</dt>
            <dd className="font-medium text-foreground">{formatNumber(row.requests, lang)}</dd>
          </div>
          <div className="flex flex-col md:flex-row md:gap-1">
            <dt className="text-muted">{t('adminAi.usage.tokens')}:</dt>
            <dd className="font-medium text-foreground">{formatNumber(row.total_tokens, lang)}</dd>
          </div>
          <div className="flex flex-col md:flex-row md:gap-1">
            <dt className="text-muted">{t('adminAi.usage.cost')}:</dt>
            <dd className="font-medium text-foreground">{formatUsd(row.cost, lang)}</dd>
          </div>
        </dl>
        <div className="min-w-0 text-xs text-muted">
          <p>{row.last_used_at ? t('adminAi.users.lastUsed', { time: formatDateTime(row.last_used_at, lang) }) : t('adminAi.users.neverUsed')}</p>
          <p data-testid="user-limits">
            {t('adminAi.users.limitsLine', {
              dailyRequests: limitText(row.limits.daily_request_limit, lang, noLimit),
              monthlyRequests: limitText(row.limits.monthly_request_limit, lang, noLimit),
              dailyTokens: limitText(row.limits.daily_token_limit, lang, noLimit),
              monthlyTokens: limitText(row.limits.monthly_token_limit, lang, noLimit),
            })}
          </p>
          {AI_LIMIT_FIELDS.some((field) => row.limit_overrides[field] !== null) ? <p className="font-medium text-accent-strong">{t('adminAi.users.custom')}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2 justify-self-start">
          <Button
            variant={viewing ? 'primary' : 'ghost'}
            size="sm"
            icon={BarChart3}
            onClick={onView}
            aria-expanded={viewing}
            aria-label={t('adminAiExtra.usage.openLabel', { name: row.user.name })}
          >
            {t('adminAiExtra.usage.open')}
          </Button>
          {!editing && editable ? (
            <Button variant="secondary" size="sm" icon={Pencil} onClick={onEdit} aria-label={t('adminAi.users.editLabel', { name: row.user.name })}>
              {t('adminAi.users.edit')}
            </Button>
          ) : null}
        </div>
      </div>
      {editing && editable ? <LimitsForm row={row} onClose={onClose} /> : null}
      {viewing ? <UserUsagePanel user={row.user} onClose={onCloseView} /> : null}
    </li>
  )
}

function LimitsForm({ row, onClose }: { row: AdminAiUserUsage; onClose: () => void }) {
  const { t } = useTranslation()
  const save = useSaveAdminAiUserLimits(row.user.uuid)
  const toast = useToast()
  const [values, setValues] = useState<Record<AiLimitField, string>>(
    () => Object.fromEntries(AI_LIMIT_FIELDS.map((field) => [field, numberInput(row.limit_overrides[field])])) as Record<AiLimitField, string>,
  )
  const errors = fieldErrors(save.error)
  const message = requestError(save.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const input = Object.fromEntries(AI_LIMIT_FIELDS.map((field) => [field, inputNumber(values[field])])) as unknown as AdminAiLimits
    save.mutate(input, {
      onSuccess: () => {
        toast.show({ title: t('ui.feedback.saved'), tone: 'success' })
        onClose()
      },
    })
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3 rounded-control border border-border bg-background p-4" noValidate data-testid="limits-form">
      {message ? (
        <Alert tone="danger" role="alert">
          {message}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {AI_LIMIT_FIELDS.map((field) => (
          <Input
            key={field}
            label={t(`adminAi.limits.${field}`)}
            type="number"
            min={0}
            value={values[field]}
            placeholder={t('adminAi.users.platformDefault')}
            onChange={(e) => setValues((current) => ({ ...current, [field]: e.target.value }))}
            error={errors[field]}
          />
        ))}
      </div>
      <p className="text-xs text-muted">{t('adminAi.users.limitsHint')}</p>
      <FormActions>
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('practice.cancel')}
        </Button>
        <Button type="submit" size="sm" icon={Save} loading={save.isPending}>
          {t('adminAi.users.saveLimits')}
        </Button>
      </FormActions>
    </form>
  )
}
