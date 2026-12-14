import { MessageSquarePlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Alert, ButtonLink } from '@/components/ui'
import { formatNumber, usageLine } from '@/features/ai/format'
import { paths } from '@/routes/paths'
import { formatDateTime } from './format'
import type { LegalAiWidgetData } from './types'

/** Advocate dashboard: Legal AI usage today, recent conversations and "Ask Legal AI" (Phase 09). */
export function LegalAiWidgetBody({ data }: { data: LegalAiWidgetData }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage

  return (
    <div className="flex flex-col gap-4">
      {!data.available && data.reason ? (
        <Alert tone={data.reason === 'consent_required' ? 'info' : 'warning'}>{t(`ai.reason.${data.reason}.short`)}</Alert>
      ) : null}
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="min-w-0 rounded-control bg-surface-muted p-3">
          <dt className="text-xs text-muted-strong">{t('dashboard.widgets.legal_ai.conversations')}</dt>
          <dd className="mt-1 text-2xl font-bold text-foreground">{formatNumber(data.conversations, lang)}</dd>
        </div>
        <div className="min-w-0 rounded-control bg-surface-muted p-3">
          <dt className="text-xs text-muted-strong">{t('dashboard.widgets.legal_ai.requestsToday')}</dt>
          <dd className="mt-1 text-sm font-semibold text-foreground">{usageLine(data.requests_today, data.daily_request_limit, lang, t)}</dd>
        </div>
      </dl>
      {data.recent.length === 0 ? (
        <p className="rounded-control border border-dashed border-border bg-surface-muted p-4 text-sm text-muted-strong">{t('dashboard.widgets.legal_ai.empty')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {data.recent.map((item) => (
            <li key={item.uuid}>
              <Link to={paths.advocate.aiConversation(item.uuid)} className="flex flex-col py-2.5 hover:text-primary">
                <span className="truncate text-sm font-medium text-foreground">{item.title}</span>
                <span className="truncate text-xs text-muted">{formatDateTime(item.last_message_at, lang)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {data.available ? (
        <ButtonLink to={paths.advocate.newAiConversation} variant="secondary" icon={MessageSquarePlus} className="self-start">
          {t('dashboard.quickActions.ask_legal_ai')}
        </ButtonLink>
      ) : null}
    </div>
  )
}
