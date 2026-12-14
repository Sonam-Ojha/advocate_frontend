import { Lock, MessagesSquare, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, BarChart } from '@/components/ui'
import type { FeesWidgetData } from '@/features/finance/types'
import { formatMoney } from '@/features/finance/format'
import { formatTime, todayIso } from '@/features/practice/format'
import { paths } from '@/routes/paths'
import { DashboardWidget } from './DashboardWidget'
import type { HearingsWidgetData, MessagesWidgetData } from './types'

/** Phase 15 widgets built from parts of the existing dashboard payload. */

function Line({ children }: { children: string }) {
  return <p className="rounded-control border border-dashed border-border bg-surface-muted p-4 text-sm text-muted-strong">{children}</p>
}

/** Advocate "Today's hearings": the hearing items dated today (practice calendar date). */
export function TodayHearings({ data }: { data: HearingsWidgetData }) {
  const { t, i18n } = useTranslation()
  const today = todayIso()
  const items = data.items.filter((item) => item.date === today)
  return (
    <div className="flex flex-col gap-3">
      <p className="text-3xl font-bold text-foreground tabular-nums">{data.today}</p>
      {items.length === 0 ? (
        <Line>{data.today > 0 ? t('dashboard.widgets.today_hearings.more', { count: data.today }) : t('dashboard.widgets.today_hearings.empty')}</Line>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li key={item.hearing_uuid ?? item.uuid}>
              <Link to={item.hearing_uuid ? paths.advocate.hearing(item.hearing_uuid) : paths.advocate.case(item.uuid)} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-foreground">{item.title}</span>
                  <span className="block truncate text-xs text-muted">{[item.court_name, item.courtroom, item.purpose].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="shrink-0 text-xs font-medium text-foreground">{formatTime(item.time, i18n.resolvedLanguage) || t('dashboard.widgets.today_hearings.noTime')}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function MoneyFigure({ label, minor, currency, tone }: { label: string; minor: number | undefined; currency: string; tone?: 'danger' }) {
  const { i18n } = useTranslation()
  return (
    <div className="min-w-0 rounded-control bg-surface-muted p-3">
      <dt className="text-xs text-muted-strong">{label}</dt>
      <dd className={tone === 'danger' ? 'mt-1 text-xl font-bold break-words text-danger-strong tabular-nums' : 'mt-1 text-xl font-bold break-words text-foreground tabular-nums'}>
        {formatMoney(minor ?? 0, currency, i18n.resolvedLanguage)}
      </dd>
    </div>
  )
}

/** Advocate "Income": money received this month and what clients still owe. */
export function IncomeSummary({ data }: { data: FeesWidgetData }) {
  const { t } = useTranslation()
  if (!data.can_view) return <Line>{t('finance.widget.noAccess')}</Line>
  const currency = data.currency ?? 'INR'
  return (
    <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="income-summary">
      <MoneyFigure label={t('finance.widget.receivedThisMonth')} minor={data.received_this_month_minor} currency={currency} />
      <MoneyFigure label={t('finance.widget.outstanding')} minor={data.outstanding_minor} currency={currency} />
    </dl>
  )
}

/**
 * Advocate "Expenses": money spent this month. Phase 15: when the payload carries both figures of this
 * month (received and spent), a small bar chart compares them — the same numbers, never estimated.
 */
export function ExpenseSummary({ data }: { data: FeesWidgetData }) {
  const { t, i18n } = useTranslation()
  if (!data.can_view) return <Line>{t('finance.widget.noAccess')}</Line>
  const currency = data.currency ?? 'INR'
  const received = data.received_this_month_minor
  const spent = data.expense_this_month_minor
  const comparable = typeof received === 'number' && typeof spent === 'number' && (received > 0 || spent > 0)
  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-1 gap-3" data-testid="expense-summary">
        <MoneyFigure label={t('finance.widget.spentThisMonth')} minor={spent} currency={currency} />
      </dl>
      {comparable ? (
        <BarChart
          title={t('dashboard.widgets.expense_summary.chartTitle')}
          description={t('dashboard.widgets.expense_summary.chartDescription')}
          height={152}
          data={[
            { label: t('finance.widget.receivedThisMonth'), value: received, tone: 'success' },
            { label: t('finance.widget.spentThisMonth'), value: spent, tone: 'danger' },
          ]}
          format={(minor) => formatMoney(Math.round(minor), currency, i18n.resolvedLanguage)}
        />
      ) : null}
    </div>
  )
}

/** Unread messages (advocates; clients use the mobile app): the total and the conversations' names — never message text. */
export function MessagesWidgetBody({ data, portal }: { data: MessagesWidgetData; portal: 'advocate' }) {
  const { t } = useTranslation()
  const open = paths[portal].conversation
  if (data.conversations.length === 0) return <Line>{t('dashboard.widgets.unread_messages.empty')}</Line>
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-strong">{t('dashboard.widgets.unread_messages.summary', { count: data.unread_total })}</p>
      <ul className="divide-y divide-border">
        {data.conversations.map((conversation) => (
          <li key={conversation.uuid}>
            <Link to={open(conversation.uuid)} className="flex items-center justify-between gap-3 py-2.5">
              <span className="flex min-w-0 items-center gap-2">
                <MessagesSquare size={16} aria-hidden className="shrink-0 text-muted" />
                <span className="truncate text-sm font-medium text-foreground">{conversation.title}</span>
              </span>
              {conversation.unread > 0 ? <Badge tone="primary">{t('nav.unreadCount', { count: conversation.unread })}</Badge> : null}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * A widget the account may not use (server: `available: false`). Shows the name and the reason, never
 * figures.
 */
export function LockedWidget({ title, reason, icon, className }: { title: string; reason: string | null; icon: LucideIcon; className?: string }) {
  const { t } = useTranslation()
  return (
    <DashboardWidget icon={icon} tone="neutral" title={title} className={className} testId="locked-widget">
      <div className="flex flex-1 flex-col items-start justify-center gap-2 rounded-control border border-dashed border-border bg-surface-muted p-4">
        <Badge icon={Lock}>{t('customize.locked')}</Badge>
        <p className="text-sm text-muted-strong">{t(`customize.reasons.${reason ?? 'unavailable'}`, { defaultValue: t('customize.reasons.unavailable') })}</p>
      </div>
    </DashboardWidget>
  )
}
