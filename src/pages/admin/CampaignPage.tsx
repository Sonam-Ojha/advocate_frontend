import { Ban, CalendarClock, Send } from 'lucide-react'
import { useCallback, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { Alert, Badge, Button, Card, CardBody, CardHeader, Input, PageHeader, QueryStates, SegmentedControl, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { CampaignForm, CampaignReportCard, CampaignStatusBadge, EmergencyBadge, type CampaignInput } from '@/features/admin/control/Campaigns'
import { toLocalInput } from '@/features/admin/control/constants'
import { useCampaign, useCampaigns, useControlWrite } from '@/features/admin/control/queries'
import { ReasonDialog } from '@/features/admin/control/ReasonDialog'
import type { CampaignDetail } from '@/features/admin/control/types'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'

/**
 * Super Admin: one notification campaign (Phase 18, D9–D10). New (`/admin/campaigns/new`), a draft or scheduled campaign (editable,
 * send now or schedule, cancel) or a sent one (read-only with its delivery report, refreshed while sending).
 */
export function CampaignPage() {
  const { uuid } = useParams()
  return uuid ? <ExistingCampaign uuid={uuid} /> : <NewCampaign />
}

function NewCampaign() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const list = useCampaigns({ page: 1 })
  const create = useControlWrite<CampaignInput, CampaignDetail>((input) => ({ path: '/admin/campaigns', method: 'POST', body: input }))
  const c = 'adminControl.campaigns'

  return (
    <div className="flex flex-col gap-6" data-testid="campaign-new">
      <PageHeader title={t(`${c}.newTitle`)} breadcrumbs={[{ label: t(`${c}.breadcrumb`), to: paths.admin.campaigns() }]} />
      <CampaignForm
        availableChannels={list.data?.available_channels ?? {}}
        submitLabel={t(`${c}.form.saveDraft`)}
        pending={create.isPending}
        error={create.error}
        onSubmit={(input) =>
          create.mutate(input, {
            onSuccess: ({ data, message }) => {
              toast.show({ title: message ?? t(`${c}.form.created`), tone: 'success' })
              void navigate(paths.admin.campaign(data.uuid), { replace: true })
            },
          })
        }
      />
    </div>
  )
}

function ExistingCampaign({ uuid }: { uuid: string }) {
  const { t } = useTranslation()
  const query = useCampaign(uuid)
  const c = 'adminControl.campaigns'
  if (!query.data) {
    return (
      <div className="flex flex-col gap-6" data-testid="campaign">
        <PageHeader title={t(`${c}.title`)} breadcrumbs={[{ label: t(`${c}.breadcrumb`), to: paths.admin.campaigns() }]} />
        <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.campaigns()} />
      </div>
    )
  }
  return <CampaignView key={`${query.data.uuid}-${query.data.status}`} campaign={query.data} />
}

function CampaignView({ campaign }: { campaign: CampaignDetail }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const c = 'adminControl.campaigns'
  const editable = (campaign.status === 'draft' || campaign.status === 'scheduled') && can('notifications.create')
  const [dirty, setDirty] = useState(false)
  const onDirtyChange = useCallback((value: boolean) => setDirty(value), [])
  const [mode, setMode] = useState<'now' | 'schedule'>(campaign.scheduled_at ? 'schedule' : 'now')
  const [when, setWhen] = useState(toLocalInput(campaign.scheduled_at))
  const [sending, setSending] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const update = useControlWrite((input: CampaignInput) => ({ path: `/admin/campaigns/${campaign.uuid}`, method: 'PATCH', body: input }))
  const send = useControlWrite((vars: { scheduled_at?: string; reason: string }) => ({ path: `/admin/campaigns/${campaign.uuid}/send`, method: 'POST', body: vars }))
  const cancel = useControlWrite((vars: { reason: string }) => ({ path: `/admin/campaigns/${campaign.uuid}/cancel`, method: 'POST', body: vars }))
  const done = (message: string | null | undefined) => toast.show({ title: message ?? t('adminControl.common.saved'), tone: 'success' })
  const date = (iso: string | null) => formatDateTime(iso, i18n.resolvedLanguage)
  const recipients = campaign.audience_counts?.total ?? campaign.recipients_count
  const scheduleIso = when ? new Date(when).toISOString() : ''

  return (
    <div className="flex flex-col gap-6" data-testid="campaign">
      <PageHeader
        title={campaign.title_en}
        breadcrumbs={[{ label: t(`${c}.breadcrumb`), to: paths.admin.campaigns() }]}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <CampaignStatusBadge status={campaign.status} />
            {campaign.emergency ? <EmergencyBadge /> : null}
            <Badge tone="neutral">{t(`${c}.audiences.${campaign.audience}`)}</Badge>
          </div>
        }
        actions={
          (campaign.status === 'draft' || campaign.status === 'scheduled') && can('notifications.send') ? (
            <Button variant="ghost" icon={Ban} onClick={() => setCancelling(true)}>
              {t(`${c}.cancel.action`)}
            </Button>
          ) : undefined
        }
      />
      {campaign.status === 'scheduled' && campaign.scheduled_at ? <Alert tone="info">{t(`${c}.scheduledFor`, { date: date(campaign.scheduled_at) })}</Alert> : null}
      {campaign.status === 'cancelled' && campaign.cancel_reason ? <Alert tone="warning">{t(`${c}.cancel.reason`, { reason: campaign.cancel_reason })}</Alert> : null}

      {campaign.report ? <CampaignReportCard report={campaign.report} sending={campaign.status === 'sending'} /> : null}

      {editable ? (
        <CampaignForm
          initial={campaign}
          availableChannels={campaign.available_channels}
          submitLabel={t(`${c}.form.saveChanges`)}
          pending={update.isPending}
          error={update.error}
          onDirtyChange={onDirtyChange}
          onSubmit={(input) => update.mutate(input, { onSuccess: ({ message }) => done(message) })}
        />
      ) : (
        <ReadOnlyCampaign campaign={campaign} />
      )}

      {campaign.status === 'draft' ? (
        can('notifications.send') ? (
          <Card role="region" aria-labelledby="campaign-send" data-testid="campaign-send">
            <CardHeader id="campaign-send" title={t(`${c}.send.title`)} description={t(`${c}.send.help`)} />
            <CardBody className="flex flex-col gap-4">
              <SegmentedControl
                label={t(`${c}.send.title`)}
                value={mode}
                options={[
                  { value: 'now', label: t(`${c}.send.now`) },
                  { value: 'schedule', label: t(`${c}.send.schedule`) },
                ]}
                onChange={(value) => setMode(value as 'now' | 'schedule')}
              />
              {mode === 'schedule' ? (
                <Input label={t(`${c}.send.when`)} hint={t(`${c}.send.whenHint`)} type="datetime-local" value={when} onChange={(event) => setWhen(event.target.value)} />
              ) : null}
              {dirty ? <p className="text-sm text-warning-strong">{t(`${c}.send.saveFirst`)}</p> : null}
              <div>
                <Button icon={mode === 'now' ? Send : CalendarClock} disabled={dirty || (mode === 'schedule' && when === '')} onClick={() => setSending(true)}>
                  {mode === 'now' ? t(`${c}.send.now`) : t(`${c}.send.schedule`)}
                </Button>
              </div>
            </CardBody>
          </Card>
        ) : (
          <Alert tone="info">{t(`${c}.send.noPermission`)}</Alert>
        )
      ) : null}

      <ReasonDialog
        open={sending}
        title={mode === 'now' ? t(`${c}.send.confirmNow`) : t(`${c}.send.confirmSchedule`)}
        description={mode === 'now' ? t(`${c}.send.confirmNowHelp`, { count: recipients }) : t(`${c}.send.confirmScheduleHelp`, { date: scheduleIso ? date(scheduleIso) : '' })}
        confirmLabel={mode === 'now' ? t(`${c}.send.now`) : t(`${c}.send.schedule`)}
        tone={mode === 'now' ? 'danger' : 'primary'}
        loading={send.isPending}
        error={send.error}
        onCancel={() => {
          setSending(false)
          send.reset()
        }}
        onConfirm={(reason) =>
          send.mutate(mode === 'schedule' ? { scheduled_at: scheduleIso, reason } : { reason }, {
            onSuccess: ({ message }) => {
              setSending(false)
              done(message)
            },
          })
        }
      />
      <ReasonDialog
        open={cancelling}
        title={t(`${c}.cancel.title`)}
        description={t(`${c}.cancel.help`)}
        confirmLabel={t(`${c}.cancel.confirm`)}
        tone="danger"
        loading={cancel.isPending}
        error={cancel.error}
        onCancel={() => {
          setCancelling(false)
          cancel.reset()
        }}
        onConfirm={(reason) =>
          cancel.mutate(
            { reason },
            {
              onSuccess: ({ message }) => {
                setCancelling(false)
                done(message)
              },
            },
          )
        }
      />
    </div>
  )
}

function ReadOnlyCampaign({ campaign }: { campaign: CampaignDetail }) {
  const { t, i18n } = useTranslation()
  const c = 'adminControl.campaigns'
  const rows: [string, string][] = [
    [t(`${c}.form.titleEn`), campaign.title_en],
    [t(`${c}.form.titleHi`), campaign.title_hi ?? '—'],
    [t(`${c}.form.bodyEn`), campaign.body_en],
    [t(`${c}.form.bodyHi`), campaign.body_hi ?? '—'],
    [t(`${c}.columns.audience`), t(`${c}.audiences.${campaign.audience}`) + (campaign.filters.verified_only ? ` · ${t(`${c}.form.verifiedOnly`)}` : '')],
    [t(`${c}.columns.channels`), campaign.channels.map((channel) => t(`${c}.channels.${channel}`)).join(', ')],
    [t(`${c}.columns.recipients`), String(campaign.recipients_count)],
  ]
  if (campaign.finished_at) rows.push([t(`${c}.statuses.sent`), formatDateTime(campaign.finished_at, i18n.resolvedLanguage) + (campaign.sent_by ? ` · ${campaign.sent_by.name}` : '')])

  return (
    <Card>
      <CardHeader title={t(`${c}.form.content`)} />
      <CardBody>
        <dl className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
          {rows.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs font-medium text-muted">{label}</dt>
              <dd className="break-words whitespace-pre-line text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </CardBody>
    </Card>
  )
}
