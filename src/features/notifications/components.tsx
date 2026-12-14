import { Bell, FlaskConical, Mail, MessageCircle, MessageSquareText, Smartphone, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, type Tone } from '@/components/ui'
import type { DeliveryStatus, NotificationChannel } from './types'

const channelIcon: Record<NotificationChannel, LucideIcon> = {
  in_app: Bell,
  push: Smartphone,
  email: Mail,
  sms: MessageSquareText,
  whatsapp: MessageCircle,
}

const deliveryTone: Record<DeliveryStatus, Tone> = {
  pending: 'neutral',
  sent: 'success',
  logged: 'neutral',
  delivered: 'success',
  failed: 'danger',
  skipped: 'warning',
}

export function ChannelBadge({ channel }: { channel: NotificationChannel }) {
  const { t } = useTranslation()
  return (
    <Badge tone="primary" icon={channelIcon[channel] ?? Bell}>
      {t(`notificationSettings.channels.${channel}`, { defaultValue: channel })}
    </Badge>
  )
}

/** Delivery status; `logged` (development adapter, nothing sent) carries a test-mode icon. */
export function DeliveryStatusBadge({ status }: { status: DeliveryStatus }) {
  const { t } = useTranslation()
  return (
    <Badge tone={deliveryTone[status] ?? 'neutral'} icon={status === 'logged' ? FlaskConical : undefined}>
      {t(`notificationSettings.deliveryStatus.${status}`, { defaultValue: status })}
    </Badge>
  )
}

export function ChannelIcon({ channel, className }: { channel: NotificationChannel; className?: string }) {
  const Icon = channelIcon[channel] ?? Bell
  return <Icon size={18} aria-hidden className={className} />
}
