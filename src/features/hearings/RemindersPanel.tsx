import { BellRing } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, Card, CardBody, CardHeader, EmptyState } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { ChannelBadge, DeliveryStatusBadge } from '@/features/notifications/components'
import { QueryState } from '@/features/practice/components'
import { ReminderStatusBadge } from './components'
import { describeCode } from './format'
import { useHearingReminders } from './queries'

/** Planned and sent reminders of one hearing, with what each channel did. */
export function RemindersPanel({ hearingUuid }: { hearingUuid: string }) {
  const { t, i18n } = useTranslation()
  const query = useHearingReminders(hearingUuid)
  const lang = i18n.resolvedLanguage

  return (
    <Card data-testid="reminders-panel">
      <CardHeader title={t('hearings.reminders.title')} description={t('hearings.reminders.description')} />
      <CardBody>
        <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        {query.data ? (
          query.data.items.length === 0 ? (
            <EmptyState icon={BellRing} title={t('hearings.reminders.empty')} description={t('hearings.reminders.emptyHint')} as="h3" className="py-6" />
          ) : (
            <ul className="flex flex-col gap-3" aria-label={t('hearings.reminders.title')}>
              {query.data.items.map((reminder) => (
                <li key={reminder.uuid} className="rounded-control border border-border p-3" data-testid="reminder">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={reminder.audience === 'client' ? 'accent' : 'primary'}>{t(`hearings.reminders.audience.${reminder.audience}`)}</Badge>
                    <span className="text-sm font-medium text-foreground">{reminder.recipient ?? t('hearings.reminders.unknownRecipient')}</span>
                    <ReminderStatusBadge status={reminder.status} />
                  </div>
                  <p className="mt-1 text-xs text-muted">
                    {t('hearings.reminders.daysBefore', { count: reminder.days_before })} ·{' '}
                    {reminder.sent_at
                      ? t('hearings.reminders.sentAt', { date: formatDateTime(reminder.sent_at, lang) })
                      : t('hearings.reminders.remindAt', { date: formatDateTime(reminder.remind_at, lang) })}
                  </p>
                  {reminder.skip_reason ? (
                    <p className="mt-1 text-xs text-warning-strong">{t('hearings.reminders.skipped', { reason: describeCode(reminder.skip_reason, t) })}</p>
                  ) : null}
                  {reminder.deliveries.length > 0 ? (
                    <ul className="mt-2 flex flex-col gap-1.5" aria-label={t('hearings.reminders.deliveries')}>
                      {reminder.deliveries.map((delivery, index) => (
                        <li key={`${delivery.channel}-${index}`} className="flex flex-wrap items-center gap-2 text-xs">
                          <ChannelBadge channel={delivery.channel} />
                          <DeliveryStatusBadge status={delivery.status} />
                          {delivery.error_code ? <span className="text-muted">{describeCode(delivery.error_code, t)}</span> : null}
                          {delivery.status === 'logged' ? <span className="text-muted">{t('notificationSettings.loggedShort')}</span> : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          )
        ) : null}
      </CardBody>
    </Card>
  )
}
