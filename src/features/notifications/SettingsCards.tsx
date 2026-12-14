import { BellOff, History } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Card, CardBody, CardHeader, Checkbox, EmptyState, Pagination, Select, SkeletonRows } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { describeCode } from '@/features/hearings/format'
import { requestError } from '@/features/tasks/errors'
import { ChannelBadge, ChannelIcon, DeliveryStatusBadge } from './components'
import { useNotificationDeliveries, useNotificationPreferences, useSaveNotificationPreferences } from './queries'
import { NOTIFICATION_CHANNELS, type NotificationCategory, type NotificationChannel } from './types'

function Loading() {
  const { t } = useTranslation()
  return (
    <SkeletonRows rows={3} avatar={false} label={t('practice.loading')} />
  )
}

/**
 * Settings: which channels each notification category uses. In-app is always
 * on; channels the server has not switched on are shown disabled with a note.
 * Each switch saves immediately.
 */
export function NotificationPreferencesCard() {
  const { t } = useTranslation()
  const query = useNotificationPreferences()
  const save = useSaveNotificationPreferences()
  const message = requestError(save.error, t)
  const anyUnavailable = query.data?.categories.some((c) => c.channels.some((ch) => !ch.available && !ch.locked)) ?? false

  const toggle = (category: NotificationCategory, channel: NotificationChannel, enabled: boolean) =>
    save.mutate({ categories: { [category]: { [channel]: enabled } } })

  return (
    <Card role="region" aria-labelledby="notification-preferences-heading" data-testid="notification-preferences">
      <CardHeader id="notification-preferences-heading" title={t('notificationSettings.title')} description={t('notificationSettings.description')} />
      <CardBody className="flex flex-col gap-5">
        {query.isPending ? <Loading /> : null}
        {query.isError ? <Alert tone="danger">{t('notificationSettings.loadError')}</Alert> : null}
        {message ? (
          <Alert tone="danger" role="alert">
            {message}
          </Alert>
        ) : null}
        {save.isSuccess && !save.isPending ? (
          <p role="status" className="text-xs font-medium text-success-strong">
            {t('account.saved')}
          </p>
        ) : null}
        {query.data?.categories.map((category) => (
          <fieldset key={category.key} className="flex flex-col gap-3">
            <legend className="text-sm font-semibold text-foreground">{t(`notificationSettings.categories.${category.key}.title`, { defaultValue: category.key })}</legend>
            <p className="-mt-1 text-xs text-muted">{t(`notificationSettings.categories.${category.key}.description`, { defaultValue: '' })}</p>
            <ul className="flex flex-col divide-y divide-border rounded-control border border-border">
              {[...category.channels]
                .sort((a, b) => NOTIFICATION_CHANNELS.indexOf(a.channel) - NOTIFICATION_CHANNELS.indexOf(b.channel))
                .map((channel) => {
                  const label = t(`notificationSettings.channels.${channel.channel}`, { defaultValue: channel.channel })
                  const usable = channel.available && !channel.locked
                  return (
                    <li key={channel.channel} className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-3 py-2">
                      <span className="flex items-center gap-2">
                        <ChannelIcon channel={channel.channel} className="shrink-0 text-muted" />
                        <Checkbox
                          label={label}
                          checked={channel.locked ? true : channel.available ? channel.enabled : false}
                          disabled={!usable || save.isPending}
                          onChange={(e) => toggle(category.key, channel.channel, e.target.checked)}
                        />
                      </span>
                      {channel.locked ? (
                        <Badge tone="primary">{t('notificationSettings.alwaysOn')}</Badge>
                      ) : !channel.available ? (
                        <Badge icon={BellOff}>{t('notificationSettings.notSetUp')}</Badge>
                      ) : null}
                    </li>
                  )
                })}
            </ul>
          </fieldset>
        ))}
        {anyUnavailable ? <p className="text-xs text-muted">{t('notificationSettings.unavailableNote')}</p> : null}
      </CardBody>
    </Card>
  )
}

/** Settings: what was sent to this account on which channel, newest first. */
export function DeliveryHistoryCard() {
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(1)
  const [channel, setChannel] = useState('')
  const query = useNotificationDeliveries({ channel, page, per_page: 10 })
  const data = query.data
  const lang = i18n.resolvedLanguage

  return (
    <Card role="region" aria-labelledby="delivery-history-heading" data-testid="delivery-history">
      <CardHeader id="delivery-history-heading" title={t('notificationSettings.historyTitle')} description={t('notificationSettings.historyDescription')} />
      <CardBody className="flex flex-col gap-4">
        <Select
          label={t('notificationSettings.channelFilter')}
          value={channel}
          onChange={(e) => {
            setChannel(e.target.value)
            setPage(1)
          }}
          className="sm:max-w-60"
        >
          <option value="">{t('notificationSettings.allChannels')}</option>
          {NOTIFICATION_CHANNELS.map((c) => (
            <option key={c} value={c}>
              {t(`notificationSettings.channels.${c}`)}
            </option>
          ))}
        </Select>
        {query.isPending ? <Loading /> : null}
        {query.isError ? <Alert tone="danger">{t('notificationSettings.historyError')}</Alert> : null}
        {data && data.items.some((d) => d.status === 'logged') ? <Alert tone="info">{t('notificationSettings.loggedExplained')}</Alert> : null}
        {data ? (
          data.items.length === 0 ? (
            <EmptyState icon={History} title={t('notificationSettings.historyEmpty')} as="h3" className="py-6" />
          ) : (
            <ul className="flex flex-col divide-y divide-border" aria-label={t('notificationSettings.historyTitle')}>
              {data.items.map((delivery) => (
                <li key={delivery.uuid} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0" data-testid="delivery">
                  <p className="text-sm font-medium text-foreground">{delivery.title}</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <ChannelBadge channel={delivery.channel} />
                    <DeliveryStatusBadge status={delivery.status} />
                    <span className="text-xs text-muted">{formatDateTime(delivery.sent_at ?? delivery.created_at, lang)}</span>
                  </div>
                  {delivery.status === 'logged' ? <p className="text-xs text-muted">{t('notificationSettings.loggedShort')}</p> : null}
                  {delivery.error_code ? <p className="text-xs text-muted">{describeCode(delivery.error_code, t)}</p> : null}
                </li>
              ))}
            </ul>
          )
        ) : null}
        {data ? (
          <Pagination
            page={data.pagination.page}
            lastPage={data.pagination.last_page}
            total={data.pagination.total}
            perPage={data.pagination.per_page}
            onChange={setPage}
          />
        ) : null}
      </CardBody>
    </Card>
  )
}
