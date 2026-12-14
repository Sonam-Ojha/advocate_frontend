import { CalendarClock, CalendarPlus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ButtonLink, Card, EmptyState } from '@/components/ui'
import { QueryState } from '@/features/practice/components'
import { todayIso } from '@/features/practice/format'
import { paths } from '@/routes/paths'
import { HearingRow } from './components'
import { useCaseHearings } from './queries'

/** Case page "Hearings" tab: the case's hearing history (latest first), the next hearing highlighted. */
export function CaseHearingsPanel({ caseUuid, readOnly }: { caseUuid: string; readOnly: boolean }) {
  const { t } = useTranslation()
  const query = useCaseHearings(caseUuid)
  const today = todayIso()

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">{t('hearings.case.description')}</p>
        {!readOnly ? (
          <ButtonLink to={paths.advocate.newHearing(caseUuid)} icon={CalendarPlus}>
            {t('hearings.schedule')}
          </ButtonLink>
        ) : null}
      </div>
      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      {query.data ? (
        <Card className="overflow-hidden">
          {query.data.items.length === 0 ? (
            <EmptyState icon={CalendarClock} title={t('hearings.case.emptyTitle')} description={t('hearings.case.emptyDescription')} as="h3" className="py-8" />
          ) : (
            <ul className="divide-y divide-border" aria-label={t('hearings.case.listLabel')}>
              {query.data.items.map((hearing) => (
                <li key={hearing.uuid}>
                  <HearingRow
                    hearing={hearing}
                    to={paths.advocate.hearing(hearing.uuid)}
                    showCase={false}
                    highlight={hearing.uuid === query.data.next}
                    today={today}
                  />
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}
    </div>
  )
}
