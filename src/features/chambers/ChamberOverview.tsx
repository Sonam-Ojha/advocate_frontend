import { useTranslation } from 'react-i18next'
import { Alert, Card, CardBody, CardHeader } from '@/components/ui'
import { formatDateTime } from '@/features/dashboard/format'
import { DetailList, QueryState } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { FigureGrid, WorkloadList } from './components'
import { chamberCan } from './permissions'
import { useChamberDashboard } from './queries'
import type { Chamber, ChamberTotals } from './types'

const TOTALS: (keyof ChamberTotals)[] = [
  'members',
  'senior_advocates',
  'advocates',
  'junior_advocates',
  'staff',
  'pending_invitations',
  'clients',
  'cases',
  'active_cases',
  'hearings_this_week',
  'overdue_hearings',
  'open_tasks',
  'overdue_tasks',
  'documents',
]
const ALERTS: (keyof ChamberTotals)[] = ['overdue_hearings', 'overdue_tasks']

/** Chamber details, plus figures and member workload for members with chamber.statistics. */
export function ChamberOverview({ chamber }: { chamber: Chamber }) {
  const { t, i18n } = useTranslation()
  const statistics = chamberCan(chamber, 'chamber.statistics')
  const dashboard = useChamberDashboard(chamber.uuid, statistics)
  const lang = i18n.resolvedLanguage

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <Card className="xl:col-span-1">
        <CardHeader title={t('chambers.overview.details')} />
        <CardBody>
          <DetailList
            className="sm:grid-cols-2 xl:grid-cols-1"
            items={[
              { label: t('chambers.overview.owner'), value: chamber.owner.name },
              { label: t('chambers.form.city'), value: chamber.city },
              { label: t('chambers.form.court'), value: chamber.court },
              { label: t('chambers.form.email'), value: chamber.email },
              { label: t('chambers.form.phone'), value: chamber.phone },
              { label: t('chambers.overview.created'), value: formatDate(chamber.created_at, lang) },
              { label: t('chambers.form.about'), value: chamber.description, wide: true },
            ]}
          />
        </CardBody>
      </Card>

      <div className="flex min-w-0 flex-col gap-6 xl:col-span-2">
        {!statistics ? (
          <Alert tone="info">{t('chambers.overview.noStatistics')}</Alert>
        ) : !dashboard.data ? (
          <QueryState isPending={dashboard.isPending} isError={dashboard.isError} error={dashboard.error} onRetry={() => void dashboard.refetch()} />
        ) : (
          <>
            <Card data-testid="chamber-totals">
              <CardHeader
                title={t('chambers.overview.statistics')}
                description={t('chambers.overview.statisticsHint', { date: formatDateTime(dashboard.data.generated_at, lang) })}
              />
              <CardBody>
                <FigureGrid
                  items={TOTALS.map((key) => ({
                    key,
                    label: t(`chambers.overview.totals.${key}`),
                    value: dashboard.data.totals[key] ?? 0,
                    alert: ALERTS.includes(key),
                  }))}
                />
              </CardBody>
            </Card>
            <Card data-testid="chamber-workload">
              <CardHeader title={t('chambers.workload.title')} description={t('chambers.workload.description')} />
              <CardBody>
                <WorkloadList items={dashboard.data.members} chamberUuid={chamber.uuid} />
              </CardBody>
            </Card>
          </>
        )}
      </div>
    </div>
  )
}
