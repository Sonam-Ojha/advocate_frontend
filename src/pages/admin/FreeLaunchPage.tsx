import { CalendarClock, CalendarX, Rocket, Save } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Checkbox, ConfirmDialog, Dialog, FormActions, FormSection, Input, PageHeader, QueryStates, Select, Textarea, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { AdminActionDialog, Facts } from '@/features/admin/people/components'
import { EntitlementsEditor } from '@/features/admin/subscriptions/components'
import { todayIn } from '@/features/admin/subscriptions/format'
import { limitDrafts, limitPayload, parseNoticeDays, wholeNumber, type LimitDraft } from '@/features/admin/subscriptions/planForm'
import { useSaveSubscriptionSettings, useSubscriptionAction, useSubscriptionSettings } from '@/features/admin/subscriptions/queries'
import { SUBSCRIPTION_FEATURES, SUBSCRIPTION_LIMITS, type ProrationPolicy, type SubscriptionSettings } from '@/features/admin/subscriptions/types'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDay } from '@/features/billing/format'

/**
 * Super Admin: free launch and subscription settings (Phase 17 D4, D7). Free launch is never switched off at once: the
 * paid mode starts on a scheduled date after advance notices; nobody is charged automatically and complimentary access
 * and paid periods are untouched. `billing.view` / `billing.edit` (scheduling and cancelling ask for the password again).
 */
export function FreeLaunchPage() {
  const { t } = useTranslation()
  const settings = useSubscriptionSettings()
  return (
    <div className="flex flex-col gap-6" data-testid="free-launch">
      <PageHeader title={t('adminSubscriptions.freeLaunch.title')} description={t('adminSubscriptions.freeLaunch.description')} />
      {!settings.data ? (
        <QueryStates skeleton="form" isPending={settings.isPending} isError={settings.isError} error={settings.error} onRetry={() => void settings.refetch()} />
      ) : (
        <>
          <StatusCard settings={settings.data} />
          <SettingsForm key={settings.data.updated_at ?? 'new'} settings={settings.data} />
        </>
      )}
    </div>
  )
}

function StatusCard({ settings }: { settings: SubscriptionSettings }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const [dialog, setDialog] = useState<'enable' | 'schedule' | 'cancel' | null>(null)
  const save = useSaveSubscriptionSettings()
  const language = i18n.resolvedLanguage
  const editable = can('billing.edit')
  const scheduled = settings.paid_mode_starts_at
  const days = settings.paid_mode_notice_days

  const facts: [string, ReactNode][] = [
    [
      t('adminSubscriptions.freeLaunch.state'),
      <Badge key="state" tone={settings.free_launch_active ? 'success' : 'neutral'}>
        {t(settings.free_launch_enabled ? (settings.free_launch_active ? 'adminSubscriptions.freeLaunch.on' : 'adminSubscriptions.freeLaunch.onInactive') : 'adminSubscriptions.freeLaunch.off')}
      </Badge>,
    ],
    [t('adminSubscriptions.freeLaunch.paidModeDate'), scheduled ? formatDay(scheduled, language) : t('adminSubscriptions.freeLaunch.notScheduled')],
    [t('adminSubscriptions.freeLaunch.noticeDays'), days.length ? t('adminSubscriptions.freeLaunch.noticeList', { days: days.join(', ') }) : '—'],
    [t('adminSubscriptions.freeLaunch.endedAt'), formatDay(settings.free_launch_ended_at, language)],
    [t('adminSubscriptions.freeLaunch.enforcement'), t(settings.enforcement_enabled ? 'adminSubscriptions.freeLaunch.enforcementOn' : 'adminSubscriptions.freeLaunch.enforcementOffText')],
    [t('adminSubscriptions.freeLaunch.trial'), settings.trial_enabled ? t('adminSubscriptions.plan.days', { count: settings.trial_days }) : t('adminSubscriptions.freeLaunch.trialOff')],
    [t('adminSubscriptions.plan.grace'), t('adminSubscriptions.plan.days', { count: settings.grace_days })],
  ]

  return (
    <Card role="region" aria-labelledby="free-launch-status-heading">
      <CardHeader
        id="free-launch-status-heading"
        title={t('adminSubscriptions.freeLaunch.statusTitle')}
        description={t('adminSubscriptions.freeLaunch.statusHelp')}
        action={
          editable ? (
            <div className="flex flex-wrap gap-2" data-testid="free-launch-actions">
              {!settings.free_launch_enabled ? (
                <Button icon={Rocket} onClick={() => setDialog('enable')}>
                  {t('adminSubscriptions.freeLaunch.enable')}
                </Button>
              ) : (
                <Button icon={CalendarClock} variant={scheduled ? 'secondary' : 'primary'} onClick={() => setDialog('schedule')}>
                  {t(scheduled ? 'adminSubscriptions.freeLaunch.reschedule' : 'adminSubscriptions.freeLaunch.schedule')}
                </Button>
              )}
              {settings.free_launch_enabled && scheduled ? (
                <Button icon={CalendarX} variant="ghost" onClick={() => setDialog('cancel')}>
                  {t('adminSubscriptions.freeLaunch.cancelSchedule')}
                </Button>
              ) : null}
            </div>
          ) : null
        }
      />
      <CardBody className="flex flex-col gap-4">
        <Facts items={facts} testId="free-launch-facts" />
        {settings.free_launch_enabled ? <p className="text-sm text-muted">{t('adminSubscriptions.freeLaunch.offExplained')}</p> : null}
      </CardBody>

      <ConfirmDialog
        open={dialog === 'enable'}
        title={t('adminSubscriptions.freeLaunch.enableTitle')}
        description={t('adminSubscriptions.freeLaunch.enableHelp')}
        confirmLabel={t('adminSubscriptions.freeLaunch.enable')}
        loading={save.isPending}
        onCancel={() => setDialog(null)}
        onConfirm={() =>
          save.mutate(
            { free_launch_enabled: true },
            {
              onSuccess: (result) => {
                toast.show({ title: result.message ?? t('adminSubscriptions.saved'), tone: 'success' })
                setDialog(null)
              },
            },
          )
        }
      >
        {save.error ? (
          <Alert tone="danger" role="alert">
            {formError(save.error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError')}
          </Alert>
        ) : null}
      </ConfirmDialog>
      {dialog === 'schedule' ? <ScheduleDialog settings={settings} onClose={() => setDialog(null)} /> : null}
      {dialog === 'cancel' ? (
        <AdminActionDialog
          title={t('adminSubscriptions.freeLaunch.cancelTitle')}
          description={t('adminSubscriptions.freeLaunch.cancelHelp', { date: formatDay(scheduled, language) })}
          path="/admin/subscription-settings/paid-mode"
          method="DELETE"
          fields={[{ name: 'reason', label: t('adminSubscriptions.reason'), required: true, minLength: 3, maxLength: 500, hint: t('adminSubscriptions.reasonHint') }]}
          confirmLabel={t('adminSubscriptions.freeLaunch.cancelSchedule')}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </Card>
  )
}

/** Schedules (or moves) the start of paid mode: explains the notices first; nobody is charged automatically. */
function ScheduleDialog({ settings, onClose }: { settings: SubscriptionSettings; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [date, setDate] = useState('')
  const [reason, setReason] = useState('')
  const [understood, setUnderstood] = useState(false)
  const action = useSubscriptionAction(() => ({ path: '/admin/subscription-settings/paid-mode', method: 'POST', body: { starts_at: date, reason: reason.trim() } }))
  const errors = fieldErrors(action.error)
  const failure = formError(action.error, t('auth.genericError'), t('auth.networkError'))
  const ready = date !== '' && reason.trim().length >= 3 && understood
  const submit = (event: FormEvent) => {
    event.preventDefault()
    action.mutate(undefined, {
      onSuccess: (result) => {
        toast.show({ title: result.message ?? t('adminSubscriptions.saved'), tone: 'success' })
        onClose()
      },
    })
  }
  return (
    <Dialog open title={t('adminSubscriptions.freeLaunch.scheduleTitle')} description={t('adminSubscriptions.freeLaunch.scheduleHelp')} closeLabel={t('ui.close')} onClose={onClose} size="lg">
      <form onSubmit={submit} noValidate className="flex flex-col gap-4" data-testid="paid-mode-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <Alert tone="warning" title={t('adminSubscriptions.freeLaunch.whatHappens')}>
          <ul className="list-disc space-y-1 pl-4" data-testid="paid-mode-explanation">
            <li>{t('adminSubscriptions.freeLaunch.explainNotices', { days: settings.paid_mode_notice_days.join(', ') || '—' })}</li>
            <li>{t('adminSubscriptions.freeLaunch.explainNoCharge')}</li>
            <li>{t('adminSubscriptions.freeLaunch.explainKept')}</li>
            <li>{t('adminSubscriptions.freeLaunch.explainAfter')}</li>
          </ul>
        </Alert>
        <Input
          label={t('adminSubscriptions.freeLaunch.startsAt')}
          type="date"
          min={todayIn(settings.timezone)}
          value={date}
          onChange={(e) => setDate(e.target.value)}
          hint={t('adminSubscriptions.freeLaunch.startsAtHint', { timezone: settings.timezone })}
          error={errors.starts_at}
          required
        />
        <Textarea label={t('adminSubscriptions.reason')} value={reason} rows={3} maxLength={500} onChange={(e) => setReason(e.target.value)} hint={t('adminSubscriptions.reasonHint')} error={errors.reason} required />
        <Checkbox label={t('adminSubscriptions.freeLaunch.understood')} checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" icon={CalendarClock} loading={action.isPending} disabled={!ready}>
            {t('adminSubscriptions.freeLaunch.scheduleConfirm')}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function SettingsForm({ settings }: { settings: SubscriptionSettings }) {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const save = useSaveSubscriptionSettings()
  const editable = can('billing.edit')
  const saved = settings.free_launch_entitlements
  const [plansVisible, setPlansVisible] = useState(settings.plans_visible)
  const [purchases, setPurchases] = useState(settings.purchases_enabled)
  const [proration, setProration] = useState<ProrationPolicy>(settings.proration_policy)
  const [notice, setNotice] = useState(settings.paid_mode_notice_days.join(', '))
  const [allFeatures, setAllFeatures] = useState(saved.features.length === 0)
  const [features, setFeatures] = useState<string[]>(saved.features)
  const [limits, setLimits] = useState<Record<string, LimitDraft>>(() => limitDrafts(saved.limits))
  const [checked, setChecked] = useState(false)
  const noticeDays = parseNoticeDays(notice)
  const limitErrors = Object.fromEntries(
    Object.entries(limits)
      .filter(([, draft]) => !draft.unlimited && wholeNumber(draft.value, 0, 100_000_000) === null)
      .map(([key]) => [`limit.${key}`, t('adminSubscriptions.builder.errors.limit')]),
  )
  const server = fieldErrors(save.error)
  const errors: Record<string, string | undefined> = {
    ...Object.fromEntries(Object.entries(server).map(([field, message]) => [field.replace('free_launch_entitlements.limits.', 'limit.'), message])),
    ...(checked ? limitErrors : {}),
    ...(checked && noticeDays === null ? { notice: t('adminSubscriptions.freeLaunch.noticeError') } : {}),
  }
  const failure = formError(save.error, t('auth.genericError'), t('auth.networkError'))
  const policies = settings.options?.proration_policies ?? ['none', 'credit_unused']

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setChecked(true)
    if (noticeDays === null || Object.keys(limitErrors).length > 0) return
    save.mutate(
      {
        plans_visible: plansVisible,
        purchases_enabled: plansVisible && purchases,
        proration_policy: proration,
        paid_mode_notice_days: noticeDays,
        free_launch_entitlements: { features: allFeatures ? [] : features, limits: limitPayload(limits) },
      },
      { onSuccess: (result) => toast.show({ title: result.message ?? t('adminSubscriptions.saved'), tone: 'success' }) },
    )
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="free-launch-settings">
      {failure && Object.keys(server).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      {!editable ? <Alert tone="info">{t('adminSubscriptions.readOnly')}</Alert> : null}
      <FormSection id="free-launch-plans" title={t('adminSubscriptions.freeLaunch.plansTitle')} description={t('adminSubscriptions.freeLaunch.plansHelp')}>
        <Checkbox label={t('adminSubscriptions.freeLaunch.plansVisible')} checked={plansVisible} disabled={!editable} onChange={(e) => setPlansVisible(e.target.checked)} />
        <div className="flex flex-col gap-1">
          <Checkbox
            label={t('adminSubscriptions.freeLaunch.purchasesEnabled')}
            checked={plansVisible && purchases}
            disabled={!editable || !plansVisible}
            onChange={(e) => setPurchases(e.target.checked)}
          />
          {!plansVisible ? <p className="text-xs text-muted">{t('adminSubscriptions.freeLaunch.purchasesNeedPlans')}</p> : null}
        </div>
        <Select
          label={t('adminSubscriptions.freeLaunch.proration')}
          value={proration}
          disabled={!editable}
          onChange={(e) => setProration(e.target.value as ProrationPolicy)}
          hint={t(`adminSubscriptions.freeLaunch.prorationHints.${proration}`)}
          error={server.proration_policy}
        >
          {policies.map((policy) => (
            <option key={policy} value={policy}>
              {t(`adminSubscriptions.freeLaunch.prorationPolicies.${policy}`)}
            </option>
          ))}
        </Select>
        <Input
          label={t('adminSubscriptions.freeLaunch.noticeDays')}
          value={notice}
          disabled={!editable}
          onChange={(e) => setNotice(e.target.value)}
          hint={t('adminSubscriptions.freeLaunch.noticeHint')}
          error={errors.notice ?? server.paid_mode_notice_days}
        />
      </FormSection>
      <FormSection id="free-launch-entitlements" title={t('adminSubscriptions.freeLaunch.entitlementsTitle')} description={t('adminSubscriptions.freeLaunch.entitlementsHelp')} columns={1}>
        <EntitlementsEditor
          idPrefix="free-launch"
          features={features}
          featureKeys={SUBSCRIPTION_FEATURES}
          limits={limits}
          limitKeys={SUBSCRIPTION_LIMITS}
          errors={errors}
          disabled={!editable}
          allFeatures={{ value: allFeatures, onChange: setAllFeatures }}
          onFeatures={setFeatures}
          onLimit={(key, draft) => setLimits((current) => ({ ...current, [key]: draft }))}
        />
      </FormSection>
      {editable ? (
        <FormActions sticky>
          <Button type="submit" icon={Save} loading={save.isPending}>
            {t('adminSubscriptions.freeLaunch.save')}
          </Button>
        </FormActions>
      ) : null}
    </form>
  )
}
