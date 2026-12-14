import type { TFunction } from 'i18next'
import { History, ListFilter, Lock, Pencil, Plus, Search, ShieldCheck, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  EmptyState,
  FilterBar,
  FormActions,
  IconButton,
  Input,
  Pagination,
  QueryStates,
  Select,
  Table,
  Textarea,
  useToast,
  type TableColumn,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { useAdminPlans } from '@/features/billing/adminQueries'
import { planName } from '@/features/billing/admin/names'
import { formatDateTime } from '@/features/dashboard/format'
import { AccountPicker } from './AccountPicker'
import { useAdminFeatures, useFeatureHistory, useFeatureOverrides, useFeaturePreview, usePlatformWrite } from './queries'
import { OVERRIDE_SCOPES, type AdminFeature, type AdminFeatureChange, type AdminFeatureOverride, type FeatureOverrideInput, type FeatureOverrideScope, type PickedAccount } from './types'

/** The feature's name in the reader's language (the server's name as a fallback for a key added later). */
function useFeatureName() {
  const { t } = useTranslation()
  return (key: string, fallback?: string) => t(`adminFeatures.names.${key}`, { defaultValue: fallback ?? key })
}

/** Global switch, verification requirement, override counts and the two actions of every feature. */
export function FeatureList() {
  const { t } = useTranslation()
  const query = useAdminFeatures()
  const [editing, setEditing] = useState<string | null>(null)
  const [overridesFor, setOverridesFor] = useState<string | null>(null)
  const features = query.data?.features ?? []
  const selected = features.find((feature) => feature.key === overridesFor) ?? null

  if (!query.data) {
    return <QueryStates skeleton="cards" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
  }

  return (
    <div className="flex flex-col gap-6">
      {selected ? <OverridesCard key={selected.key} feature={selected} onClose={() => setOverridesFor(null)} /> : null}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2" data-testid="feature-list">
        {features.map((feature) => (
          <FeatureCard
            key={feature.key}
            feature={feature}
            editing={editing === feature.key}
            onEdit={() => setEditing(feature.key)}
            onCloseEdit={() => setEditing(null)}
            showingOverrides={overridesFor === feature.key}
            onOverrides={() => setOverridesFor(feature.key)}
          />
        ))}
      </div>
      {features.length === 0 ? <EmptyState icon={ListFilter} title={t('adminFeatures.empty')} /> : null}
    </div>
  )
}

function stateText(t: TFunction, feature: AdminFeature): string {
  const value = feature.env_default ? t('adminFeatures.on') : t('adminFeatures.off')
  if (feature.setting === null) return t('adminFeatures.stateDefault', { value })
  return feature.setting ? t('adminFeatures.stateOn') : t('adminFeatures.stateOff')
}

interface FeatureCardProps {
  feature: AdminFeature
  editing: boolean
  onEdit: () => void
  onCloseEdit: () => void
  showingOverrides: boolean
  onOverrides: () => void
}

function FeatureCard({ feature, editing, onEdit, onCloseEdit, showingOverrides, onOverrides }: FeatureCardProps) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const name = useFeatureName()(feature.key, feature.name)
  const headingId = `feature-${feature.key}-heading`
  const o = feature.overrides
  const overrideLine = OVERRIDE_SCOPES.map((scope) => t('adminFeatures.overrideCount', { scope: t(`adminFeatures.scopes.${scope}`), active: o[scope].active, total: o[scope].total })).join(' · ')

  return (
    <Card role="region" aria-labelledby={headingId} data-testid={`feature-${feature.key}`}>
      <CardHeader
        id={headingId}
        title={name}
        action={
          <span className="flex flex-wrap items-center gap-2">
            {feature.beta ? (
              <Badge tone="accent" data-testid="feature-beta">
                {t('adminControl.features.beta')}
              </Badge>
            ) : null}
            <Badge tone={feature.enabled ? 'success' : 'neutral'} data-testid="feature-state">
              {feature.enabled ? t('adminFeatures.on') : t('adminFeatures.off')}
            </Badge>
          </span>
        }
      />
      <CardBody className="flex flex-col gap-3">
        <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted">{t('adminFeatures.globalState')}</dt>
            <dd className="text-foreground">{stateText(t, feature)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="text-xs font-medium text-muted">{t('adminFeatures.verification')}</dt>
            <dd className="text-foreground">{feature.requires_verification ? t('adminFeatures.verificationRequired') : t('adminFeatures.verificationNotRequired')}</dd>
          </div>
          {feature.controllable ? (
            <div className="min-w-0 sm:col-span-2">
              <dt className="text-xs font-medium text-muted">{t('adminFeatures.overrides')}</dt>
              <dd className="text-foreground" data-testid="override-counts">
                {overrideLine}
              </dd>
            </div>
          ) : null}
          {feature.coming_soon_en ? (
            <div className="min-w-0 sm:col-span-2">
              <dt className="text-xs font-medium text-muted">{t('adminControl.features.comingSoonEn')}</dt>
              <dd className="break-words text-foreground" data-testid="coming-soon-label">
                {feature.coming_soon_en}
              </dd>
            </div>
          ) : null}
          {feature.updated_at ? (
            <div className="min-w-0 sm:col-span-2">
              <dt className="text-xs font-medium text-muted">{t('adminFeatures.lastChange')}</dt>
              <dd className="text-muted">
                {[formatDateTime(feature.updated_at, i18n.resolvedLanguage), feature.updated_by ? t('adminAiExtra.by', { name: feature.updated_by.name }) : null].filter(Boolean).join(' · ')}
              </dd>
            </div>
          ) : null}
        </dl>
        {!feature.controllable ? (
          <Alert tone="info">
            <span className="flex items-start gap-2" data-testid="not-controllable">
              <Lock size={14} aria-hidden className="mt-0.5 shrink-0" />
              {t('adminFeatures.notControllable')}
            </span>
          </Alert>
        ) : editing ? (
          <SettingForm feature={feature} onClose={onCloseEdit} />
        ) : (
          <div className="flex flex-wrap gap-2">
            {can('features.edit') ? (
              <Button size="sm" variant="secondary" icon={Pencil} onClick={onEdit} aria-label={t('adminFeatures.changeLabel', { name })}>
                {t('adminFeatures.change')}
              </Button>
            ) : null}
            <Button size="sm" variant={showingOverrides ? 'primary' : 'ghost'} icon={ListFilter} onClick={onOverrides} aria-label={t('adminFeatures.overridesLabel', { name })}>
              {t('adminFeatures.manageOverrides')}
            </Button>
          </div>
        )}
      </CardBody>
    </Card>
  )
}

type SettingChoice = 'default' | 'on' | 'off'

/** Global state (on / off / back to the configured default) and the verification requirement, with a reason. */
function SettingForm({ feature, onClose }: { feature: AdminFeature; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [choice, setChoice] = useState<SettingChoice>(feature.setting === null ? 'default' : feature.setting ? 'on' : 'off')
  const [verification, setVerification] = useState(feature.requires_verification)
  const [beta, setBeta] = useState(feature.beta)
  const [comingSoonEn, setComingSoonEn] = useState(feature.coming_soon_en ?? '')
  const [comingSoonHi, setComingSoonHi] = useState(feature.coming_soon_hi ?? '')
  const [reason, setReason] = useState('')
  const save = usePlatformWrite(() => ({
    path: `/admin/features/${feature.key}`,
    method: 'PATCH',
    body: {
      enabled: choice === 'default' ? null : choice === 'on',
      requires_verification: verification,
      beta,
      coming_soon_en: comingSoonEn.trim() || null,
      coming_soon_hi: comingSoonHi.trim() || null,
      reason: reason.trim(),
    },
  }))
  const errors = fieldErrors(save.error)
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))
  const turningOff = choice === 'off' || (choice === 'default' && !feature.env_default)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(undefined, {
      onSuccess: (message) => {
        toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
        onClose()
      },
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-control border border-border bg-background p-4" data-testid="feature-setting-form">
      {failure && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      <Select label={t('adminFeatures.globalState')} value={choice} onChange={(event) => setChoice(event.target.value as SettingChoice)} error={errors.enabled}>
        <option value="default">{t('adminFeatures.choiceDefault', { value: feature.env_default ? t('adminFeatures.on') : t('adminFeatures.off') })}</option>
        <option value="on">{t('adminFeatures.choiceOn')}</option>
        <option value="off">{t('adminFeatures.choiceOff')}</option>
      </Select>
      {turningOff ? <p className="text-xs text-warning-strong">{t('adminFeatures.offNote')}</p> : null}
      <Checkbox label={t('adminFeatures.requireVerification')} checked={verification} onChange={(event) => setVerification(event.target.checked)} />
      <p className="text-xs text-muted">{t('adminFeatures.requireVerificationHint')}</p>
      <Checkbox label={t('adminControl.features.betaLabel')} checked={beta} onChange={(event) => setBeta(event.target.checked)} />
      <p className="text-xs text-muted">{t('adminControl.features.betaHint')}</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Input label={t('adminControl.features.comingSoonEn')} value={comingSoonEn} maxLength={120} onChange={(event) => setComingSoonEn(event.target.value)} error={errors.coming_soon_en} />
        <Input label={t('adminControl.features.comingSoonHi')} value={comingSoonHi} maxLength={120} lang="hi" onChange={(event) => setComingSoonHi(event.target.value)} error={errors.coming_soon_hi} />
      </div>
      <p className="text-xs text-muted">{t('adminControl.features.comingSoonHint')}</p>
      <Textarea label={t('adminConsole.reason')} value={reason} rows={2} maxLength={1000} onChange={(event) => setReason(event.target.value)} error={errors.reason} required />
      <FormActions>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          {t('ui.cancel')}
        </Button>
        <Button type="submit" size="sm" loading={save.isPending} disabled={reason.trim().length < 3}>
          {t('adminFeatures.save')}
        </Button>
      </FormActions>
    </form>
  )
}

function targetText(t: TFunction, override: AdminFeatureOverride, language: string | undefined): string {
  const target = override.target
  if (!target) return t('adminFeatures.targetGone')
  if (target.type === 'user') return [target.name, target.email].filter(Boolean).join(' · ')
  if (target.type === 'role') return t(`adminFeatures.roles.${target.role}`)
  return planName({ name: target.name }, language)
}

/** Overrides of one feature: list (scope filter, active only), add (user / role / plan) and remove, each with a reason. */
function OverridesCard({ feature, onClose }: { feature: AdminFeature; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const name = useFeatureName()(feature.key, feature.name)
  const [scope, setScope] = useState<FeatureOverrideScope | ''>('')
  const [active, setActive] = useState(false)
  const [page, setPage] = useState(1)
  const [adding, setAdding] = useState(false)
  const query = useFeatureOverrides(feature.key, { scope, active, page })
  const heading = useRef<HTMLHeadingElement>(null)
  const language = i18n.resolvedLanguage
  const editable = can('features.edit') && feature.controllable

  useEffect(() => heading.current?.focus(), [])

  return (
    <Card role="region" aria-labelledby="feature-overrides-heading" data-testid="feature-overrides">
      <div className="flex items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
        <div className="min-w-0">
          <h2 id="feature-overrides-heading" ref={heading} tabIndex={-1} className="text-base font-semibold text-foreground focus:outline-none">
            {t('adminFeatures.overridesTitle', { name })}
          </h2>
          <p className="mt-1 text-sm text-muted">{t('adminFeatures.overridesDescription')}</p>
        </div>
        <IconButton icon={X} label={t('ui.close')} onClick={onClose} className="-mt-1 -mr-1 shrink-0" />
      </div>
      <CardBody className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <Select
            label={t('adminFeatures.scope')}
            value={scope}
            onChange={(event) => {
              setScope(event.target.value as FeatureOverrideScope | '')
              setPage(1)
            }}
            className="sm:w-48"
          >
            <option value="">{t('adminFeatures.anyScope')}</option>
            {OVERRIDE_SCOPES.map((value) => (
              <option key={value} value={value}>
                {t(`adminFeatures.scopes.${value}`)}
              </option>
            ))}
          </Select>
          <Checkbox
            label={t('adminFeatures.activeOnly')}
            checked={active}
            onChange={(event) => {
              setActive(event.target.checked)
              setPage(1)
            }}
          />
          {editable && !adding ? (
            <Button size="sm" icon={Plus} className="sm:ml-auto" onClick={() => setAdding(true)}>
              {t('adminFeatures.addOverride')}
            </Button>
          ) : null}
        </div>
        {adding ? <OverrideForm feature={feature} onClose={() => setAdding(false)} /> : null}
        {!query.data ? (
          <QueryStates inline skeleton="list" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <p className="text-sm text-muted">{t('adminFeatures.noOverrides')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border" aria-label={t('adminFeatures.overridesTitle', { name })}>
            {query.data.items.map((override) => (
              <OverrideRow key={override.uuid} override={override} editable={editable} target={targetText(t, override, language)} />
            ))}
          </ul>
        )}
        {query.data && query.data.pagination.last_page > 1 ? (
          <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
        ) : null}
      </CardBody>
    </Card>
  )
}

function OverrideRow({ override, editable, target }: { override: AdminFeatureOverride; editable: boolean; target: string }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const language = i18n.resolvedLanguage
  const [removing, setRemoving] = useState(false)
  const [reason, setReason] = useState('')
  const remove = usePlatformWrite(() => ({ path: `/admin/features/overrides/${override.uuid}`, method: 'DELETE', body: { reason: reason.trim() } }))
  const errors = fieldErrors(remove.error)
  const failure = formError(remove.error, t('auth.genericError'), t('auth.networkError'))

  return (
    <li className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0" data-testid={`override-${override.uuid}`}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-0 basis-full sm:flex-1">
          <p className="text-sm font-medium break-words text-foreground">{target}</p>
          <p className="text-xs text-muted">
            {[
              t(`adminFeatures.scopes.${override.scope}`),
              override.expires_at ? t('adminFeatures.until', { time: formatDateTime(override.expires_at, language) }) : t('adminFeatures.noExpiry'),
              override.created_by ? t('adminAiExtra.by', { name: override.created_by.name }) : null,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <Badge tone={override.enabled ? 'success' : 'danger'}>{override.enabled ? t('adminFeatures.overrideOn') : t('adminFeatures.overrideOff')}</Badge>
        {!override.active ? <Badge tone="neutral">{t('adminFeatures.expired')}</Badge> : null}
        {editable && !removing ? (
          <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setRemoving(true)} aria-label={t('adminFeatures.removeLabel', { target })}>
            {t('adminFeatures.remove')}
          </Button>
        ) : null}
      </div>
      <p className="text-sm break-words text-muted">{t('adminAiExtra.reasonLine', { reason: override.reason })}</p>
      {removing ? (
        <form
          noValidate
          className="mt-1 flex flex-col gap-2 rounded-control border border-border bg-background p-3"
          data-testid="override-remove-form"
          onSubmit={(event) => {
            event.preventDefault()
            remove.mutate(undefined, {
              onSuccess: (message) => {
                toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
                setRemoving(false)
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
            <Button type="button" variant="ghost" size="sm" onClick={() => setRemoving(false)}>
              {t('ui.cancel')}
            </Button>
            <Button type="submit" variant="danger" size="sm" loading={remove.isPending} disabled={reason.trim().length < 3}>
              {t('adminFeatures.confirmRemove')}
            </Button>
          </FormActions>
        </form>
      ) : null}
    </li>
  )
}

/** `YYYY-MM-DDTHH:MM` from a datetime-local input to an ISO time with the browser's offset. */
function localToIso(value: string): string | undefined {
  if (!value) return undefined
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString()
}

function OverrideForm({ feature, onClose }: { feature: AdminFeature; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const [scope, setScope] = useState<FeatureOverrideScope>('user')
  const [account, setAccount] = useState<PickedAccount | null>(null)
  const [role, setRole] = useState<'advocate' | 'client'>('advocate')
  const [plan, setPlan] = useState('')
  const [enabled, setEnabled] = useState<'on' | 'off'>('off')
  const [expires, setExpires] = useState('')
  const [reason, setReason] = useState('')
  const canSeePlans = can('billing.view')
  const plans = useAdminPlans(scope === 'plan' && canSeePlans)
  const save = usePlatformWrite((input: FeatureOverrideInput) => ({ path: `/admin/features/${feature.key}/overrides`, method: 'POST', body: input }))
  const errors = fieldErrors(save.error)
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))
  const target = scope === 'user' ? (account?.uuid ?? '') : scope === 'role' ? role : plan

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const expiresAt = localToIso(expires)
    save.mutate(
      { scope, target, enabled: enabled === 'on', reason: reason.trim(), ...(expiresAt ? { expires_at: expiresAt } : {}) },
      {
        onSuccess: (message) => {
          toast.show({ title: message ?? t('adminConsole.saved'), tone: 'success' })
          onClose()
        },
      },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-3 rounded-control border border-border bg-background p-4" data-testid="override-form">
      {failure && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Select label={t('adminFeatures.scope')} value={scope} onChange={(event) => setScope(event.target.value as FeatureOverrideScope)} error={errors.scope}>
          {OVERRIDE_SCOPES.map((value) => (
            <option key={value} value={value}>
              {t(`adminFeatures.scopes.${value}`)}
            </option>
          ))}
        </Select>
        <Select label={t('adminFeatures.overrideState')} value={enabled} onChange={(event) => setEnabled(event.target.value as 'on' | 'off')} error={errors.enabled}>
          <option value="off">{t('adminFeatures.overrideOff')}</option>
          <option value="on">{t('adminFeatures.overrideOn')}</option>
        </Select>
      </div>
      {scope === 'user' ? (
        <AccountPicker label={t('adminFeatures.account')} value={account} onChange={setAccount} error={errors.target} />
      ) : scope === 'role' ? (
        <Select label={t('adminFeatures.role')} value={role} onChange={(event) => setRole(event.target.value as 'advocate' | 'client')} error={errors.target}>
          <option value="advocate">{t('adminFeatures.roles.advocate')}</option>
          <option value="client">{t('adminFeatures.roles.client')}</option>
        </Select>
      ) : canSeePlans ? (
        <Select label={t('adminFeatures.plan')} value={plan} onChange={(event) => setPlan(event.target.value)} error={errors.target}>
          <option value="">{t('adminFeatures.choosePlan')}</option>
          {(plans.data?.plans ?? []).map((item) => (
            <option key={item.uuid} value={item.uuid}>
              {planName(item, i18n.resolvedLanguage)}
            </option>
          ))}
        </Select>
      ) : (
        <p className="text-sm text-muted">{t('adminFeatures.plansNeedBilling')}</p>
      )}
      <Input
        label={t('adminFeatures.expires')}
        type="datetime-local"
        value={expires}
        onChange={(event) => setExpires(event.target.value)}
        hint={t('adminFeatures.expiresHint')}
        error={errors.expires_at}
        className="sm:max-w-xs"
      />
      <Textarea label={t('adminConsole.reason')} value={reason} rows={2} maxLength={1000} onChange={(event) => setReason(event.target.value)} error={errors.reason} required />
      <FormActions>
        <Button type="button" variant="ghost" size="sm" onClick={onClose}>
          {t('ui.cancel')}
        </Button>
        <Button type="submit" size="sm" icon={Plus} loading={save.isPending} disabled={reason.trim().length < 3 || target === ''}>
          {t('adminFeatures.saveOverride')}
        </Button>
      </FormActions>
    </form>
  )
}

/** One state (`{enabled, requires_verification}` or an override snapshot) in words. */
function describe(t: TFunction, state: Record<string, unknown> | null, language: string | undefined): string {
  if (!state) return '—'
  const parts: string[] = []
  if ('target' in state && typeof state.target === 'string') {
    parts.push(state.target === 'advocate' || state.target === 'client' ? t(`adminFeatures.roles.${state.target}`) : t('adminFeatures.targetId', { id: state.target.slice(0, 8) }))
  }
  if ('enabled' in state) parts.push(state.enabled === null ? t('adminFeatures.default') : state.enabled ? t('adminFeatures.on') : t('adminFeatures.off'))
  if (state.requires_verification === true) parts.push(t('adminFeatures.verificationRequired'))
  if (typeof state.expires_at === 'string') parts.push(t('adminFeatures.until', { time: formatDateTime(state.expires_at, language) }))
  return parts.join(' · ') || '—'
}

/** Every change of the switches and overrides (append-only), newest first. */
export function FeatureHistory() {
  const { t, i18n } = useTranslation()
  const featureName = useFeatureName()
  const features = useAdminFeatures()
  const [feature, setFeature] = useState('')
  const [page, setPage] = useState(1)
  const query = useFeatureHistory({ feature, page })
  const language = i18n.resolvedLanguage

  const columns: TableColumn<AdminFeatureChange>[] = [
    { key: 'when', header: t('adminFeatures.history.when'), className: 'whitespace-nowrap', cell: (row) => <span className="text-muted">{formatDateTime(row.created_at, language)}</span> },
    { key: 'feature', header: t('adminFeatures.history.feature'), cell: (row) => <span className="font-medium text-foreground">{featureName(row.feature)}</span> },
    {
      key: 'change',
      header: t('adminFeatures.history.change'),
      cell: (row) => (
        <span>
          {t(`adminFeatures.history.changes.${row.change}`)}
          {row.scope ? <span className="block text-xs text-muted">{t(`adminFeatures.scopes.${row.scope}`)}</span> : null}
        </span>
      ),
    },
    {
      key: 'detail',
      header: t('adminFeatures.history.detail'),
      hideBelow: 'md',
      cell: (row) => (
        <span className="text-xs text-muted">
          {describe(t, row.before, language)} → {describe(t, row.after, language)}
        </span>
      ),
    },
    { key: 'reason', header: t('adminConsole.reason'), cell: (row) => <span className="block max-w-xs text-sm break-words text-muted">{row.reason}</span> },
    { key: 'admin', header: t('adminFeatures.history.admin'), hideBelow: 'lg', cell: (row) => <span className="text-muted">{row.admin?.name ?? '—'}</span> },
  ]

  return (
    <div className="flex flex-col gap-4" data-testid="feature-history">
      <FilterBar label={t('adminFeatures.history.filters')}>
        <Select
          label={t('adminFeatures.history.feature')}
          value={feature}
          onChange={(event) => {
            setFeature(event.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminFeatures.history.allFeatures')}</option>
          {(features.data?.features ?? []).map((item) => (
            <option key={item.key} value={item.key}>
              {featureName(item.key, item.name)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState icon={History} title={t('adminFeatures.history.empty')} />
        </Card>
      ) : (
        <Table<AdminFeatureChange>
          caption={t('adminFeatures.history.title')}
          columns={columns}
          rows={query.data.items}
          rowKey={(row) => row.uuid}
          footer={
            <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
          }
        />
      )}
    </div>
  )
}

/** Every feature as one account has it now, with what decided it (`GET /admin/features/preview`). */
export function FeaturePreview() {
  const { t } = useTranslation()
  const featureName = useFeatureName()
  const [account, setAccount] = useState<PickedAccount | null>(null)
  const query = useFeaturePreview(account?.uuid ?? '')

  return (
    <div className="flex flex-col gap-4" data-testid="feature-preview">
      <Card>
        <CardHeader title={t('adminFeatures.preview.title')} description={t('adminFeatures.preview.description')} />
        <CardBody>
          <AccountPicker label={t('adminFeatures.account')} value={account} onChange={setAccount} testId="preview-picker" />
        </CardBody>
      </Card>
      {!account ? null : !query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Card role="region" aria-labelledby="preview-result-heading">
          <CardHeader
            id="preview-result-heading"
            title={t('adminFeatures.preview.for', { name: query.data.user.name })}
            description={query.data.user.roles.map((role) => t(`adminFeatures.roles.${role}`, { defaultValue: role })).join(' · ')}
          />
          <CardBody>
            <ul className="flex flex-col divide-y divide-border" data-testid="preview-features">
              {query.data.features.map((item) => (
                <li key={item.key} className="flex flex-wrap items-center gap-2 py-2.5 first:pt-0 last:pb-0" data-testid={`preview-${item.key}`}>
                  <span className="min-w-0 basis-full text-sm font-medium text-foreground sm:flex-1">{featureName(item.key, item.name)}</span>
                  <Badge tone={item.enabled ? 'success' : item.reason === 'verification_required' ? 'warning' : 'neutral'} icon={item.reason === 'verification_required' ? ShieldCheck : undefined}>
                    {item.enabled ? t('adminFeatures.on') : t(`adminFeatures.reasons.${item.reason ?? 'disabled'}`)}
                  </Badge>
                  <span className="text-xs text-muted">{t('adminFeatures.preview.source', { source: t(`adminFeatures.sources.${item.source}`, { defaultValue: item.source }) })}</span>
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      )}
      {!account ? <EmptyState icon={Search} title={t('adminFeatures.preview.pick')} /> : null}
    </div>
  )
}
