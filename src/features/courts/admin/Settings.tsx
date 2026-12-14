import { useState, type FormEvent } from 'react'
import { useAdminAccess } from '@/features/admin/access'
import { useTranslation } from 'react-i18next'
import { Alert, Button, Card, CardBody, CardHeader, Input, Select } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { useCourtAdminSettings, useUpdateCourtAdminSettings } from './queries'
import type { CourtAdminSettings, ReportingMode } from './types'

/** Live board rules: who may report, when "approaching" alerts go out, and when a report counts as out of date. */
export function CourtSettingsAdmin() {
  const query = useCourtAdminSettings()
  if (!query.data) return <QueryState skeleton="form" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
  return <SettingsForm settings={query.data} />
}

function SettingsForm({ settings }: { settings: CourtAdminSettings }) {
  const canEdit = useAdminAccess().can('courts.edit')
  const { t } = useTranslation()
  const update = useUpdateCourtAdminSettings()
  const [mode, setMode] = useState<ReportingMode>(settings.reporting_mode)
  const [approaching, setApproaching] = useState(String(settings.approaching_items))
  const [stale, setStale] = useState(String(settings.stale_minutes))
  const errors = fieldErrors(update.error)
  const message = requestError(update.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    update.mutate({ reporting_mode: mode, approaching_items: Number(approaching), stale_minutes: Number(stale) })
  }

  return (
    <Card data-testid="courts-settings">
      <CardHeader title={t('adminCourts.settings.title')} description={t('adminCourts.settings.description')} />
      <CardBody>
        <form onSubmit={submit} noValidate className="flex flex-col gap-4">
          {message && Object.keys(errors).length === 0 ? (
            <Alert tone="danger" role="alert">
              {message}
            </Alert>
          ) : null}
          {update.isSuccess ? (
            <Alert tone="success" role="status">
              {t('adminCourts.settings.saved')}
            </Alert>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label={t('adminCourts.settings.mode')}
              hint={t(`adminCourts.settings.modeHint.${mode}`)}
              value={mode}
              onChange={(e) => setMode(e.target.value as ReportingMode)}
              error={errors.reporting_mode}
            >
              <option value="all">{t('adminCourts.settings.modes.all')}</option>
              <option value="approved">{t('adminCourts.settings.modes.approved')}</option>
            </Select>
            <Input
              label={t('adminCourts.settings.approaching')}
              hint={t('adminCourts.settings.approachingHint')}
              type="number"
              min={1}
              max={50}
              value={approaching}
              onChange={(e) => setApproaching(e.target.value)}
              error={errors.approaching_items}
            />
            <Input
              label={t('adminCourts.settings.stale')}
              hint={t('adminCourts.settings.staleHint')}
              type="number"
              min={5}
              max={720}
              value={stale}
              onChange={(e) => setStale(e.target.value)}
              error={errors.stale_minutes}
            />
          </div>
          <p className="text-xs text-muted">{t('adminCourts.settings.timezone', { timezone: settings.timezone })}</p>
          {canEdit ? (
            <div>
              <Button type="submit" loading={update.isPending}>
                {t('adminCourts.save')}
              </Button>
            </div>
          ) : null}
        </form>
      </CardBody>
    </Card>
  )
}
