import { Ban, Plus, Save, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Badge,
  BarChart,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  FormActions,
  IconButton,
  Input,
  QueryStates,
  SegmentedControl,
  Textarea,
  useToast,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { inputNumber, numberInput } from '@/features/ai/adminForm'
import { formatNumber } from '@/features/ai/format'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime, intlLocale } from '@/features/dashboard/format'
import { AI_ADMIN_KEYS, useAiComplimentaryLimits, useAiUserUsage, usePlatformWrite } from './queries'
import { AI_PROFILE_LIMITS, type AiAdjustmentInput, type AiComplimentaryLimits, type AiProfileLimit, type AiUsageAdjustment, type AiUsageWindow } from './types'

function limitText(value: number | null, language: string | undefined, noLimit: string): string {
  return value === null ? noLimit : formatNumber(value, language)
}

/**
 * Phase 16: AI limits for advocates with complimentary access (`GET|PUT /admin/ai/complimentary-limits`). When the
 * profile is off they get the platform defaults; when on, these four limits (empty = no limit, 0 = none). Saving asks
 * for the password again (handled by the API client).
 */
export function ComplimentaryLimitsCard() {
  const { t } = useTranslation()
  const query = useAiComplimentaryLimits()
  return (
    <Card role="region" aria-labelledby="ai-complimentary-limits-heading" data-testid="ai-complimentary-limits">
      <CardHeader id="ai-complimentary-limits-heading" title={t('adminAiExtra.complimentary.title')} description={t('adminAiExtra.complimentary.description')} />
      <CardBody>
        {!query.data ? (
          <QueryStates inline skeleton="form" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : (
          <LimitsProfileForm key={query.data.updated_at ?? 'new'} profile={query.data} />
        )}
      </CardBody>
    </Card>
  )
}

function LimitsProfileForm({ profile }: { profile: AiComplimentaryLimits }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const editable = useAdminAccess().can('ai.edit')
  const toast = useToast()
  const [enabled, setEnabled] = useState(profile.enabled)
  const [values, setValues] = useState<Record<AiProfileLimit, string>>(
    () => Object.fromEntries(AI_PROFILE_LIMITS.map((field) => [field, numberInput(profile[field])])) as Record<AiProfileLimit, string>,
  )
  const [reason, setReason] = useState('')
  const save = usePlatformWrite(
    () => ({
      path: '/admin/ai/complimentary-limits',
      method: 'PUT',
      body: { enabled, ...Object.fromEntries(AI_PROFILE_LIMITS.map((field) => [field, inputNumber(values[field])])), ...(reason.trim() ? { reason: reason.trim() } : {}) },
    }),
    AI_ADMIN_KEYS,
  )
  const errors = fieldErrors(save.error)
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(undefined, { onSuccess: (message) => toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' }) })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="ai-complimentary-limits-form">
      {failure && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      <fieldset role="none" disabled={!editable} className="m-0 flex min-w-0 flex-col gap-4 border-0 p-0">
        <Checkbox label={t('adminAiExtra.complimentary.enabled')} checked={enabled} onChange={(event) => setEnabled(event.target.checked)} />
        <p className="text-sm text-muted">{enabled ? t('adminAiExtra.complimentary.onHelp') : t('adminAiExtra.complimentary.offHelp')}</p>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {AI_PROFILE_LIMITS.map((field) => (
            <Input
              key={field}
              label={t(`adminAi.limits.${field}`)}
              type="number"
              min={0}
              value={values[field]}
              placeholder={t('adminAi.limits.noLimit')}
              onChange={(event) => setValues((current) => ({ ...current, [field]: event.target.value }))}
              hint={t('adminAiExtra.complimentary.platformDefault', { value: limitText(profile.platform_defaults[field], lang, t('adminAi.limits.noLimit')) })}
              error={errors[field]}
              disabled={!enabled || !editable}
            />
          ))}
        </div>
        <p className="text-xs text-muted">{t('adminAiExtra.complimentary.hint')}</p>
        {editable ? (
          <Textarea label={t('adminAiExtra.reasonOptional')} value={reason} rows={2} maxLength={1000} onChange={(event) => setReason(event.target.value)} error={errors.reason} />
        ) : null}
      </fieldset>
      {profile.updated_at ? <p className="text-xs text-muted">{t('adminAiExtra.complimentary.updated', { time: formatDateTime(profile.updated_at, lang) })}</p> : null}
      {editable ? (
        <FormActions>
          <Button type="submit" icon={Save} loading={save.isPending}>
            {t('adminAiExtra.complimentary.save')}
          </Button>
        </FormActions>
      ) : null}
    </form>
  )
}

/** "8 Dec" for a YYYY-MM-DD date (a calendar date; no UTC shift). */
function shortDate(date: string, language: string | undefined): string {
  const [y, m, d] = date.split('-').map(Number)
  return new Intl.DateTimeFormat(intlLocale(language), { day: 'numeric', month: 'short' }).format(new Date(y, m - 1, d))
}

function WindowSummary({ title, window }: { title: string; window: AiUsageWindow }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const noLimit = t('adminAi.limits.noLimit')
  return (
    <div className="flex min-w-0 flex-col gap-1 rounded-control border border-border bg-background p-3 text-sm">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</p>
      <p className="text-foreground">
        {t('adminAiExtra.usage.requestsLine', { used: formatNumber(window.requests, lang), limit: limitText(window.request_limit, lang, noLimit) })}
      </p>
      <p className="text-foreground">{t('adminAiExtra.usage.tokensLine', { used: formatNumber(window.tokens, lang), limit: limitText(window.token_limit, lang, noLimit) })}</p>
      <p className="text-xs text-muted">
        {t('adminAiExtra.usage.remaining', {
          requests: limitText(window.remaining_requests, lang, noLimit),
          tokens: limitText(window.remaining_tokens, lang, noLimit),
        })}
      </p>
      {window.extra_requests > 0 || window.extra_tokens > 0 ? (
        <p className="text-xs text-accent-strong">
          {t('adminAiExtra.usage.extraInForce', { requests: formatNumber(window.extra_requests, lang), tokens: formatNumber(window.extra_tokens, lang) })}
        </p>
      ) : null}
      <p className="text-xs text-muted">{t('adminAiExtra.usage.resets', { time: formatDateTime(window.resets_at, lang) })}</p>
    </div>
  )
}

/**
 * Phase 16: one advocate's AI use (`GET /admin/ai/users/{uuid}/usage`: counts per day, limits in force, extra allowance;
 * never message text) and the extra allowance for today or this month (add / withdraw, both with a reason; the advocate
 * is notified of an addition).
 */
export function UserUsagePanel({ user, onClose }: { user: { uuid: string; name: string }; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const editable = useAdminAccess().can('ai.edit')
  const query = useAiUserUsage(user.uuid)
  const [adding, setAdding] = useState(false)
  const data = query.data
  const peak = data ? Math.max(0, ...data.by_day.map((day) => day.requests)) : 0

  return (
    <section className="flex flex-col gap-4 rounded-control border border-border bg-surface p-4" aria-label={t('adminAiExtra.usage.title', { name: user.name })} data-testid="ai-user-usage">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-foreground">{t('adminAiExtra.usage.title', { name: user.name })}</h3>
          <p className="text-xs text-muted">{t('adminAiExtra.usage.noText')}</p>
        </div>
        <IconButton icon={X} label={t('ui.close')} onClick={onClose} className="-mt-1 -mr-1 shrink-0" />
      </div>
      {!data ? (
        <QueryStates inline skeleton="list" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <WindowSummary title={t('adminAiExtra.usage.today')} window={data.current.daily} />
            <WindowSummary title={t('adminAiExtra.usage.month')} window={data.current.monthly} />
          </div>
          {data.pending > 0 ? <p className="text-xs text-muted">{t('adminAiExtra.usage.pending', { value: data.pending })}</p> : null}
          {peak > 0 ? (
            <BarChart
              title={t('adminAiExtra.usage.chart', { from: shortDate(data.range.from, lang), to: shortDate(data.range.to, lang) })}
              data={data.by_day.map((day) => ({ label: shortDate(day.date, lang), value: day.requests }))}
              format={(value) => formatNumber(Math.round(value), lang)}
            />
          ) : (
            <p className="text-sm text-muted">{t('adminAiExtra.usage.noUse')}</p>
          )}

          <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-semibold text-foreground">{t('adminAiExtra.adjustments.title')}</h4>
              {editable && !adding ? (
                <Button size="sm" variant="secondary" icon={Plus} onClick={() => setAdding(true)}>
                  {t('adminAiExtra.adjustments.add')}
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted">{t('adminAiExtra.adjustments.description')}</p>
            {adding ? <AdjustmentForm userUuid={user.uuid} onClose={() => setAdding(false)} /> : null}
            {data.adjustments.length === 0 ? (
              <p className="text-sm text-muted">{t('adminAiExtra.adjustments.empty')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border" data-testid="ai-adjustments">
                {data.adjustments.map((adjustment) => (
                  <AdjustmentRow key={adjustment.uuid} adjustment={adjustment} editable={editable} />
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  )
}

function AdjustmentRow({ adjustment, editable }: { adjustment: AiUsageAdjustment; editable: boolean }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const toast = useToast()
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  const cancel = usePlatformWrite(() => ({ path: `/admin/ai/adjustments/${adjustment.uuid}/cancel`, method: 'POST', body: { reason: reason.trim() } }), AI_ADMIN_KEYS)
  const errors = fieldErrors(cancel.error)
  const failure = formError(cancel.error, t('auth.genericError'), t('auth.networkError'))
  const state = adjustment.cancelled_at ? 'cancelled' : adjustment.in_force ? 'in_force' : 'ended'

  return (
    <li className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0" data-testid={`adjustment-${adjustment.uuid}`}>
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 basis-full text-sm font-medium text-foreground sm:flex-1">
          {t(`adminAiExtra.adjustments.periods.${adjustment.period}`, { key: adjustment.period_key })} ·{' '}
          {t('adminAiExtra.adjustments.amount', { requests: formatNumber(adjustment.extra_requests, lang), tokens: formatNumber(adjustment.extra_tokens, lang) })}
        </p>
        <Badge tone={state === 'in_force' ? 'success' : state === 'cancelled' ? 'danger' : 'neutral'}>{t(`adminAiExtra.adjustments.states.${state}`)}</Badge>
        {editable && state === 'in_force' && !cancelling ? (
          <Button size="sm" variant="ghost" icon={Ban} onClick={() => setCancelling(true)}>
            {t('adminAiExtra.adjustments.cancel')}
          </Button>
        ) : null}
      </div>
      <p className="text-sm break-words text-muted">{t('adminAiExtra.reasonLine', { reason: adjustment.reason })}</p>
      <p className="text-xs text-muted">
        {[adjustment.created_by ? t('adminAiExtra.by', { name: adjustment.created_by.name }) : null, formatDateTime(adjustment.created_at, lang)].filter(Boolean).join(' · ')}
      </p>
      {adjustment.cancelled_at ? (
        <p className="text-xs break-words text-muted">
          {t('adminAiExtra.adjustments.cancelledLine', {
            time: formatDateTime(adjustment.cancelled_at, lang),
            name: adjustment.cancelled_by?.name ?? '—',
            reason: adjustment.cancel_reason ?? '',
          })}
        </p>
      ) : null}
      {cancelling ? (
        <form
          className="mt-1 flex flex-col gap-2 rounded-control border border-border bg-background p-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            cancel.mutate(undefined, {
              onSuccess: (message) => {
                toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
                setCancelling(false)
              },
            })
          }}
        >
          {failure && Object.keys(errors).length === 0 ? (
            <Alert tone="danger" role="alert">
              {failure}
            </Alert>
          ) : null}
          <Textarea label={t('adminConsole.reason')} value={reason} rows={2} maxLength={1000} onChange={(event) => setReason(event.target.value)} error={errors.reason} required />
          <FormActions>
            <Button type="button" variant="ghost" size="sm" onClick={() => setCancelling(false)}>
              {t('ui.cancel')}
            </Button>
            <Button type="submit" variant="danger" size="sm" loading={cancel.isPending} disabled={reason.trim().length < 3}>
              {t('adminAiExtra.adjustments.confirmCancel')}
            </Button>
          </FormActions>
        </form>
      ) : null}
    </li>
  )
}

function AdjustmentForm({ userUuid, onClose }: { userUuid: string; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [period, setPeriod] = useState<'day' | 'month'>('day')
  const [requests, setRequests] = useState('')
  const [tokens, setTokens] = useState('')
  const [reason, setReason] = useState('')
  const add = usePlatformWrite((input: AiAdjustmentInput) => ({ path: `/admin/ai/users/${userUuid}/adjustments`, method: 'POST', body: input }), AI_ADMIN_KEYS)
  const errors = fieldErrors(add.error)
  const failure = formError(add.error, t('auth.genericError'), t('auth.networkError'))

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const extraRequests = inputNumber(requests)
    const extraTokens = inputNumber(tokens)
    add.mutate(
      { period, ...(extraRequests !== null ? { extra_requests: extraRequests } : {}), ...(extraTokens !== null ? { extra_tokens: extraTokens } : {}), reason: reason.trim() },
      {
        onSuccess: (message) => {
          toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
          onClose()
        },
      },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-control border border-border bg-background p-3" data-testid="ai-adjustment-form">
      {failure && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      <SegmentedControl
        label={t('adminAiExtra.adjustments.period')}
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'day', label: t('adminAiExtra.adjustments.today') },
          { value: 'month', label: t('adminAiExtra.adjustments.thisMonth') },
        ]}
        className="max-w-full self-start"
      />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label={t('adminAiExtra.adjustments.requests')} type="number" min={0} value={requests} onChange={(event) => setRequests(event.target.value)} error={errors.extra_requests} />
        <Input label={t('adminAiExtra.adjustments.tokens')} type="number" min={0} value={tokens} onChange={(event) => setTokens(event.target.value)} error={errors.extra_tokens} />
      </div>
      <p className="text-xs text-muted">{t('adminAiExtra.adjustments.hint')}</p>
      <Textarea label={t('adminConsole.reason')} value={reason} rows={2} maxLength={1000} onChange={(event) => setReason(event.target.value)} error={errors.reason} required />
      <FormActions>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          {t('ui.cancel')}
        </Button>
        <Button type="submit" size="sm" icon={Plus} loading={add.isPending} disabled={reason.trim().length < 3}>
          {t('adminAiExtra.adjustments.save')}
        </Button>
      </FormActions>
    </form>
  )
}
