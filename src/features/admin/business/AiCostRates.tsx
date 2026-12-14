import { CalendarX, Plus, Save, Server, Tag } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Dialog, Input, QueryStates, Select, Table, Textarea, useToast, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useAdminWrite } from '@/features/admin/queries'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { moneyInput, parseMoney } from '@/features/finance/calc'
import { FigureBadge } from './components'
import { formatMinor, isoDate, longDate } from './format'
import { useProviderLabel } from './hooks'
import { useAiCostRates } from './queries'
import type { AiCostRates, AiInfrastructureCost, AiModelPrice } from './types'

type EndTarget = { kind: 'prices' | 'infrastructure'; uuid: string; name: string; from: string }

/**
 * AI cost rates (Phase 17, D16; docs/AI_COST_MANAGEMENT.md §2): token prices per million tokens, monthly infrastructure
 * estimates (e.g. the Ollama server) and alert thresholds. Numbers for the estimate only: nothing here buys credits or turns a
 * provider on. Rates are never deleted: a rate is ended on a date. Changes need `ai.edit`.
 */
export function AiCostRatesSection() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const rates = useAiCostRates()
  const [adding, setAdding] = useState<'price' | 'infrastructure' | null>(null)
  const [ending, setEnding] = useState<EndTarget | null>(null)
  const editable = can('ai.edit')

  return (
    <section aria-labelledby="ai-rates-heading" className="flex flex-col gap-4" data-testid="ai-cost-rates">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0 basis-full sm:flex-1">
          <h2 id="ai-rates-heading" className="text-lg font-semibold text-foreground">
            {t('adminBusiness.aiRates.title')}
          </h2>
          <p className="mt-0.5 text-sm text-muted-strong">{t('adminBusiness.aiRates.description')}</p>
        </div>
        {editable && rates.data ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon={Tag} onClick={() => setAdding('price')}>
              {t('adminBusiness.aiRates.addPrice')}
            </Button>
            <Button variant="secondary" icon={Server} onClick={() => setAdding('infrastructure')}>
              {t('adminBusiness.aiRates.addInfrastructure')}
            </Button>
          </div>
        ) : null}
      </div>

      {!rates.data ? (
        <QueryStates skeleton="table" isPending={rates.isPending} isError={rates.isError} error={rates.error} onRetry={() => void rates.refetch()} />
      ) : (
        <>
          {adding === 'price' ? <PriceForm rates={rates.data} onClose={() => setAdding(null)} /> : null}
          {adding === 'infrastructure' ? <InfrastructureForm rates={rates.data} onClose={() => setAdding(null)} /> : null}
          <PricesTable rates={rates.data} editable={editable} onEnd={setEnding} />
          <InfrastructureTable rates={rates.data} editable={editable} onEnd={setEnding} />
          <ThresholdsCard key={JSON.stringify(rates.data.settings)} rates={rates.data} editable={editable} />
        </>
      )}
      {ending ? <EndRateDialog target={ending} onClose={() => setEnding(null)} /> : null}
    </section>
  )
}

function period(from: string, until: string | null, language: string | undefined, openLabel: string): string {
  return `${longDate(from, language)} – ${until ? longDate(until, language) : openLabel}`
}

function PricesTable({ rates, editable, onEnd }: { rates: AiCostRates; editable: boolean; onEnd: (target: EndTarget) => void }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const provider = useProviderLabel()
  const columns: TableColumn<AiModelPrice>[] = [
    {
      key: 'model',
      header: t('adminBusiness.aiRates.model'),
      cell: (row) => (
        <div className="min-w-36">
          <p className="font-medium break-words text-foreground">{row.model ?? t('adminBusiness.aiRates.providerDefault')}</p>
          <p className="text-xs text-muted">{provider(row.provider)}</p>
        </div>
      ),
    },
    { key: 'input', header: t('adminBusiness.aiRates.inputPrice'), align: 'right', cell: (row) => formatMinor(row.input_minor_per_million, row.currency, lang) },
    { key: 'output', header: t('adminBusiness.aiRates.outputPrice'), align: 'right', cell: (row) => formatMinor(row.output_minor_per_million, row.currency, lang) },
    {
      key: 'period',
      header: t('adminBusiness.aiRates.period'),
      cell: (row) => <span className="text-sm whitespace-nowrap">{period(row.effective_from, row.effective_until, lang, t('adminBusiness.aiRates.open'))}</span>,
    },
    { key: 'notes', header: t('adminBusiness.aiRates.notes'), hideBelow: 'lg', cell: (row) => <span className="text-xs break-words text-muted">{row.notes ?? ''}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">{t('adminBusiness.actions')}</span>,
      align: 'right',
      cell: (row) =>
        editable && (row.effective_until === null || row.effective_until >= isoDate(new Date())) ? (
          <Button
            size="sm"
            variant="ghost"
            icon={CalendarX}
            aria-label={t('adminBusiness.aiRates.endFor', { name: row.model ?? provider(row.provider) })}
            onClick={() => onEnd({ kind: 'prices', uuid: row.uuid, name: row.model ?? provider(row.provider), from: row.effective_from })}
          >
            {t('adminBusiness.aiRates.end')}
          </Button>
        ) : null,
    },
  ]
  return (
    <div className="flex flex-col gap-2" data-testid="ai-prices">
      <h3 className="text-base font-semibold text-foreground">{t('adminBusiness.aiRates.prices')}</h3>
      <p className="text-xs text-muted-strong">{t('adminBusiness.aiRates.pricesHint', { currency: rates.currency })}</p>
      <Table<AiModelPrice> caption={t('adminBusiness.aiRates.prices')} columns={columns} rows={rates.prices} rowKey={(row) => row.uuid} empty={{ icon: Tag, title: t('adminBusiness.aiRates.noPrices') }} />
    </div>
  )
}

function InfrastructureTable({ rates, editable, onEnd }: { rates: AiCostRates; editable: boolean; onEnd: (target: EndTarget) => void }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const provider = useProviderLabel()
  const columns: TableColumn<AiInfrastructureCost>[] = [
    {
      key: 'label',
      header: t('adminBusiness.aiRates.label'),
      cell: (row) => (
        <div className="min-w-36">
          <p className="font-medium break-words text-foreground">{row.label}</p>
          <p className="text-xs text-muted">{provider(row.provider)}</p>
        </div>
      ),
    },
    { key: 'monthly', header: t('adminBusiness.aiRates.monthly'), align: 'right', cell: (row) => formatMinor(row.monthly_amount_minor, row.currency, lang) },
    {
      key: 'period',
      header: t('adminBusiness.aiRates.period'),
      cell: (row) => <span className="text-sm whitespace-nowrap">{period(row.effective_from, row.effective_until, lang, t('adminBusiness.aiRates.open'))}</span>,
    },
    { key: 'notes', header: t('adminBusiness.aiRates.notes'), hideBelow: 'lg', cell: (row) => <span className="text-xs break-words text-muted">{row.notes ?? ''}</span> },
    {
      key: 'actions',
      header: <span className="sr-only">{t('adminBusiness.actions')}</span>,
      align: 'right',
      cell: (row) =>
        editable && (row.effective_until === null || row.effective_until >= isoDate(new Date())) ? (
          <Button
            size="sm"
            variant="ghost"
            icon={CalendarX}
            aria-label={t('adminBusiness.aiRates.endFor', { name: row.label })}
            onClick={() => onEnd({ kind: 'infrastructure', uuid: row.uuid, name: row.label, from: row.effective_from })}
          >
            {t('adminBusiness.aiRates.end')}
          </Button>
        ) : null,
    },
  ]
  return (
    <div className="flex flex-col gap-2" data-testid="ai-infrastructure">
      <h3 className="text-base font-semibold text-foreground">{t('adminBusiness.aiRates.infrastructure')}</h3>
      <p className="text-xs text-muted-strong">{t('adminBusiness.aiRates.infrastructureHint')}</p>
      <Table<AiInfrastructureCost>
        caption={t('adminBusiness.aiRates.infrastructure')}
        columns={columns}
        rows={rates.infrastructure}
        rowKey={(row) => row.uuid}
        empty={{ icon: Server, title: t('adminBusiness.aiRates.noInfrastructure') }}
      />
    </div>
  )
}

/** Rupee amount typed in a form → minor units, or an error message. */
function useAmount() {
  const { t } = useTranslation()
  return (text: string, required: boolean): { value: number | null; error?: string } => {
    if (text.trim() === '') return required ? { value: null, error: t('adminBusiness.form.amountRequired') } : { value: null }
    const value = parseMoney(text)
    return value === null ? { value: null, error: t('adminBusiness.form.amountInvalid') } : { value }
  }
}

function PriceForm({ rates, onClose }: { rates: AiCostRates; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const provider = useProviderLabel()
  const amount = useAmount()
  const [values, setValues] = useState({ provider: rates.providers[0] ?? '', model: '', input: '', output: '', from: isoDate(new Date()), until: '', notes: '' })
  const [checked, setChecked] = useState(false)
  const write = useAdminWrite((body: Record<string, unknown>) => ({ path: '/admin/analytics/ai-cost/prices', method: 'POST', body }))
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const input = amount(values.input, true)
  const output = amount(values.output, true)
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (input.value === null || output.value === null || !values.provider || !values.from) return
    write.mutate(
      {
        provider: values.provider,
        model: values.model.trim() || null,
        input_minor_per_million: input.value,
        output_minor_per_million: output.value,
        effective_from: values.from,
        effective_until: values.until || null,
        notes: values.notes.trim() || null,
      },
      {
        onSuccess: (message) => {
          toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
          onClose()
        },
      },
    )
  }

  return (
    <Card data-testid="ai-price-form">
      <CardHeader title={t('adminBusiness.aiRates.addPrice')} description={t('adminBusiness.aiRates.addPriceHint', { currency: rates.currency })} />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {failure && Object.keys(errors).length === 0 ? (
            <Alert tone="danger" role="alert">
              {failure}
            </Alert>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Select label={t('adminBusiness.aiRates.provider')} value={values.provider} onChange={set('provider')} error={errors.provider} required>
              {rates.providers.map((p) => (
                <option key={p} value={p}>
                  {provider(p)}
                </option>
              ))}
            </Select>
            <Input label={t('adminBusiness.aiRates.modelOptional')} value={values.model} maxLength={120} hint={t('adminBusiness.aiRates.modelHint')} onChange={set('model')} error={errors.model} />
            <Input
              label={t('adminBusiness.aiRates.inputPriceField', { currency: rates.currency })}
              inputMode="decimal"
              value={values.input}
              onChange={set('input')}
              error={(checked ? input.error : undefined) ?? errors.input_minor_per_million}
              required
            />
            <Input
              label={t('adminBusiness.aiRates.outputPriceField', { currency: rates.currency })}
              inputMode="decimal"
              value={values.output}
              onChange={set('output')}
              error={(checked ? output.error : undefined) ?? errors.output_minor_per_million}
              required
            />
            <Input label={t('adminBusiness.aiRates.from')} type="date" value={values.from} onChange={set('from')} error={errors.effective_from} required />
            <Input label={t('adminBusiness.aiRates.untilOptional')} type="date" value={values.until} min={values.from || undefined} onChange={set('until')} error={errors.effective_until} />
          </div>
          <Textarea label={t('adminBusiness.aiRates.notesOptional')} value={values.notes} maxLength={500} rows={2} onChange={set('notes')} error={errors.notes} />
          <p className="text-xs text-muted-strong">{t('adminBusiness.aiRates.noSpend')}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('ui.cancel')}
            </Button>
            <Button type="submit" icon={Plus} loading={write.isPending}>
              {t('adminBusiness.aiRates.savePrice')}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

function InfrastructureForm({ rates, onClose }: { rates: AiCostRates; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const provider = useProviderLabel()
  const amount = useAmount()
  const [values, setValues] = useState({ provider: rates.providers.includes('ollama') ? 'ollama' : (rates.providers[0] ?? ''), label: '', monthly: '', from: isoDate(new Date()), until: '', notes: '' })
  const [checked, setChecked] = useState(false)
  const write = useAdminWrite((body: Record<string, unknown>) => ({ path: '/admin/analytics/ai-cost/infrastructure', method: 'POST', body }))
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const monthly = amount(values.monthly, true)
  const set = (key: keyof typeof values) => (e: { target: { value: string } }) => setValues((v) => ({ ...v, [key]: e.target.value }))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (monthly.value === null || !values.label.trim() || !values.from) return
    write.mutate(
      {
        provider: values.provider,
        label: values.label.trim(),
        monthly_amount_minor: monthly.value,
        effective_from: values.from,
        effective_until: values.until || null,
        notes: values.notes.trim() || null,
      },
      {
        onSuccess: (message) => {
          toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
          onClose()
        },
      },
    )
  }

  return (
    <Card data-testid="ai-infrastructure-form">
      <CardHeader title={t('adminBusiness.aiRates.addInfrastructure')} description={t('adminBusiness.aiRates.addInfrastructureHint')} />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {failure && Object.keys(errors).length === 0 ? (
            <Alert tone="danger" role="alert">
              {failure}
            </Alert>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <Select label={t('adminBusiness.aiRates.provider')} value={values.provider} onChange={set('provider')} error={errors.provider} required>
              {rates.providers.map((p) => (
                <option key={p} value={p}>
                  {provider(p)}
                </option>
              ))}
            </Select>
            <Input
              label={t('adminBusiness.aiRates.label')}
              value={values.label}
              maxLength={120}
              placeholder={t('adminBusiness.aiRates.labelPlaceholder')}
              onChange={set('label')}
              error={(checked && !values.label.trim() ? t('adminBusiness.form.required') : undefined) ?? errors.label}
              required
            />
            <Input
              label={t('adminBusiness.aiRates.monthlyField', { currency: rates.currency })}
              inputMode="decimal"
              value={values.monthly}
              onChange={set('monthly')}
              error={(checked ? monthly.error : undefined) ?? errors.monthly_amount_minor}
              required
            />
            <Input label={t('adminBusiness.aiRates.from')} type="date" value={values.from} onChange={set('from')} error={errors.effective_from} required />
            <Input label={t('adminBusiness.aiRates.untilOptional')} type="date" value={values.until} min={values.from || undefined} onChange={set('until')} error={errors.effective_until} />
          </div>
          <Textarea label={t('adminBusiness.aiRates.notesOptional')} value={values.notes} maxLength={500} rows={2} onChange={set('notes')} error={errors.notes} />
          <p className="text-xs text-muted-strong">{t('adminBusiness.aiRates.noSpend')}</p>
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('ui.cancel')}
            </Button>
            <Button type="submit" icon={Plus} loading={write.isPending}>
              {t('adminBusiness.aiRates.saveInfrastructure')}
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

/** Ends a price or an infrastructure estimate on a date (rates are never deleted). */
function EndRateDialog({ target, onClose }: { target: EndTarget; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const today = isoDate(new Date())
  const [until, setUntil] = useState(target.from > today ? target.from : today)
  const [reason, setReason] = useState('')
  const write = useAdminWrite(() => ({
    path: `/admin/analytics/ai-cost/${target.kind}/${target.uuid}/end`,
    method: 'POST',
    body: { effective_until: until, ...(reason.trim() ? { reason: reason.trim() } : {}) },
  }))
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const submit = (event: FormEvent) => {
    event.preventDefault()
    write.mutate(undefined, {
      onSuccess: (message) => {
        toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
        onClose()
      },
    })
  }
  return (
    <Dialog open title={t('adminBusiness.aiRates.endTitle', { name: target.name })} description={t('adminBusiness.aiRates.endHint')} closeLabel={t('ui.close')} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="end-rate-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <Input label={t('adminBusiness.aiRates.lastDay')} type="date" value={until} min={target.from} onChange={(e) => setUntil(e.target.value)} error={errors.effective_until} required />
        <Textarea label={t('adminBusiness.form.reasonOptional')} value={reason} maxLength={1000} rows={2} onChange={(e) => setReason(e.target.value)} error={errors.reason} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" loading={write.isPending} disabled={!until}>
            {t('adminBusiness.aiRates.end')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** Daily and monthly alert thresholds of the estimated AI cost (empty = off). */
function ThresholdsCard({ rates, editable }: { rates: AiCostRates; editable: boolean }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const toast = useToast()
  const amount = useAmount()
  const [daily, setDaily] = useState(moneyInput(rates.settings.daily_threshold_minor))
  const [monthly, setMonthly] = useState(moneyInput(rates.settings.monthly_threshold_minor))
  const [reason, setReason] = useState('')
  const [checked, setChecked] = useState(false)
  const write = useAdminWrite((body: Record<string, unknown>) => ({ path: '/admin/analytics/ai-cost/settings', method: 'PUT', body }))
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const d = amount(daily, false)
  const m = amount(monthly, false)
  const show = (minor: number | null) => (minor === null ? t('adminBusiness.aiRates.off') : formatMinor(minor, rates.currency, lang))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (d.error || m.error) return
    write.mutate(
      { daily_threshold_minor: d.value, monthly_threshold_minor: m.value, ...(reason.trim() ? { reason: reason.trim() } : {}) },
      { onSuccess: (message) => toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' }) },
    )
  }

  return (
    <Card data-testid="ai-thresholds">
      <CardHeader title={t('adminBusiness.aiRates.thresholds')} description={t('adminBusiness.aiRates.thresholdsHint')} action={<FigureBadge label="estimated" />} />
      <CardBody>
        {editable ? (
          <form onSubmit={submit} noValidate className="flex flex-col gap-4">
            {failure && Object.keys(errors).length === 0 ? (
              <Alert tone="danger" role="alert">
                {failure}
              </Alert>
            ) : null}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label={t('adminBusiness.aiRates.dailyThreshold', { currency: rates.currency })}
                inputMode="decimal"
                value={daily}
                hint={t('adminBusiness.aiRates.emptyOff')}
                onChange={(e) => setDaily(e.target.value)}
                error={(checked ? d.error : undefined) ?? errors.daily_threshold_minor}
              />
              <Input
                label={t('adminBusiness.aiRates.monthlyThreshold', { currency: rates.currency })}
                inputMode="decimal"
                value={monthly}
                hint={t('adminBusiness.aiRates.emptyOff')}
                onChange={(e) => setMonthly(e.target.value)}
                error={(checked ? m.error : undefined) ?? errors.monthly_threshold_minor}
              />
            </div>
            <Textarea label={t('adminBusiness.form.reasonOptional')} value={reason} maxLength={1000} rows={2} onChange={(e) => setReason(e.target.value)} error={errors.reason} />
            <div className="flex justify-end">
              <Button type="submit" icon={Save} loading={write.isPending}>
                {t('adminBusiness.aiRates.saveThresholds')}
              </Button>
            </div>
          </form>
        ) : (
          <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-muted">{t('adminBusiness.aiRates.dailyThreshold', { currency: rates.currency })}</dt>
              <dd className="font-semibold text-foreground">{show(rates.settings.daily_threshold_minor)}</dd>
            </div>
            <div>
              <dt className="text-muted">{t('adminBusiness.aiRates.monthlyThreshold', { currency: rates.currency })}</dt>
              <dd className="font-semibold text-foreground">{show(rates.settings.monthly_threshold_minor)}</dd>
            </div>
          </dl>
        )}
      </CardBody>
    </Card>
  )
}
