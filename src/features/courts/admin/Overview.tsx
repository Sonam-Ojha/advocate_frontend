import { DatabaseZap, Gavel, Landmark, ListOrdered, Megaphone, ShieldCheck, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Card, CardBody, CardHeader, StatCard } from '@/components/ui'
import { QueryState } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { SourceBadge } from '../components'
import { useCourtOverview } from './queries'

/** Counts only: how much the tracker is used. Never a case, a CNR number or a party. */
export function CourtOverview() {
  const { t, i18n } = useTranslation()
  const query = useCourtOverview()
  const data = query.data
  if (!data) return <QueryState skeleton="dashboard" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />

  const official = data.official
  return (
    <div className="flex flex-col gap-6" data-testid="courts-overview">
      {!data.feature_enabled ? <Alert tone="warning">{t('adminCourts.overview.disabled')}</Alert> : null}
      <Card>
        <CardHeader title={t('adminCourts.overview.sourceTitle')} description={t('adminCourts.overview.sourceDescription')} />
        <CardBody className="flex flex-col gap-3">
          {data.provider ? (
            <p className="flex flex-wrap items-center gap-2 text-sm text-foreground">
              <SourceBadge source={data.provider.source} />
              {t('adminCourts.overview.activeProvider', { provider: data.provider.label })}
            </p>
          ) : (
            <Alert tone="info" title={t('adminCourts.overview.noProviderTitle')}>
              {t('adminCourts.overview.noProvider')}
            </Alert>
          )}
          <p className="text-sm text-muted">
            {t('adminCourts.overview.requests', { ok: data.provider_requests_30_days.succeeded, failed: data.provider_requests_30_days.failed })}
          </p>
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('adminCourts.overview.reportsToday')} value={data.board.reports_today} icon={Megaphone} tone="primary" footer={t('adminCourts.overview.reports30', { count: data.board.reports_30_days })} />
        <StatCard label={t('adminCourts.overview.roomsToday')} value={data.board.rooms_today} icon={Gavel} tone="accent" footer={t('adminCourts.overview.reportersToday', { count: data.board.reporters_today })} />
        <StatCard label={t('adminCourts.overview.courts')} value={data.directory.courts} icon={Landmark} footer={t('adminCourts.overview.courtrooms', { count: data.directory.courtrooms, inactive: data.directory.inactive_courts })} />
        <StatCard label={t('adminCourts.overview.causeListToday')} value={data.tracking.cause_list_entries_today} icon={ListOrdered} tone="success" footer={t('adminCourts.overview.courtRecords', { count: data.tracking.cases_with_court_record })} />
        <StatCard label={t('adminCourts.overview.approved')} value={data.reporters.approved} icon={ShieldCheck} tone="success" />
        <StatCard label={t('adminCourts.overview.blocked')} value={data.reporters.blocked} icon={Users} tone="danger" />
        <StatCard label={t('adminCourts.overview.providerCalls')} value={data.provider_requests_30_days.succeeded + data.provider_requests_30_days.failed} icon={DatabaseZap} footer={t('adminCourts.overview.last30')} />
      </div>

      <Card>
        <CardHeader title={t('adminCourts.overview.officialTitle')} description={t('adminCourts.overview.officialDescription')} />
        <CardBody>
          <ul className="flex flex-col gap-1.5 text-sm break-all text-foreground">
            {official.cnr_search_url ? <li>{t('adminCourts.overview.cnrSearch', { url: official.cnr_search_url })}</li> : null}
            {official.high_court_url ? <li>{t('adminCourts.overview.highCourts', { url: official.high_court_url })}</li> : null}
            {official.cause_list_url ? <li>{t('adminCourts.overview.causeLists', { url: official.cause_list_url })}</li> : null}
            {official.sms_number ? <li>{t('adminCourts.overview.sms', { prefix: official.sms_prefix ?? '', number: official.sms_number })}</li> : null}
          </ul>
          <p className="mt-3 text-xs text-muted">{t('adminCourts.overview.today', { date: formatDate(data.today, i18n.resolvedLanguage) })}</p>
        </CardBody>
      </Card>
    </div>
  )
}
