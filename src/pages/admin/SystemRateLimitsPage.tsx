import { Gauge, Pencil, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Checkbox, FilterBar, Input, PageHeader, QueryStates, SearchField, Table, useToast, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useControlWrite } from '@/features/admin/control/queries'
import { ReasonDialog } from '@/features/admin/control/ReasonDialog'
import { rateLimitName, rateValue, settingProblem } from '@/features/admin/system/format'
import { useSystemSettings } from '@/features/admin/system/queries'
import type { SystemSettingField } from '@/features/admin/system/types'

type Row = { key: string; name: string; field: SystemSettingField }

/**
 * Super Admin: rate limits (Phase 19, D5, docs/SYSTEM_OPERATIONS.md). Every named limiter with its current number, default and the
 * requests it refused in the last 24 hours. A limit is changed one at a time with a reason; sign-in, code, registration, password, admin
 * and two-factor limits are critical (the server asks for the password again). `system.view`; editing needs `system.edit`.
 */
export function SystemRateLimitsPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const editable = can('system.edit')
  const query = useSystemSettings('rate_limits')
  const [search, setSearch] = useState('')
  const [criticalOnly, setCriticalOnly] = useState(false)
  const [editing, setEditing] = useState<Row | null>(null)
  const [value, setValue] = useState('')
  const [problem, setProblem] = useState<string | null>(null)
  const save = useControlWrite((vars: { values: Record<string, number>; reason: string }) => ({ path: '/admin/system/settings/rate_limits', method: 'PUT', body: vars }))
  const r = 'adminSystem.rateLimits'
  const st = 'adminSystem.settings'

  const rows: Row[] = query.data ? Object.entries(query.data.fields).map(([key, field]) => ({ key, field, name: rateLimitName(t, key, field) })) : []
  const term = search.trim().toLowerCase()
  const shown = rows.filter((row) => (!criticalOnly || row.field.critical) && (term === '' || row.name.toLowerCase().includes(term) || row.key.includes(term)))

  const open = (row: Row) => {
    setEditing(row)
    setValue(String(row.field.value ?? ''))
    setProblem(null)
  }
  const close = () => {
    setEditing(null)
    setProblem(null)
    save.reset()
  }
  const confirm = (reason: string) => {
    if (!editing) return
    const found = settingProblem(t, editing.field, value)
    setProblem(found)
    if (found) return
    save.mutate(
      { values: { [editing.key]: Number(value.trim()) }, reason },
      {
        onSuccess: ({ message }) => {
          close()
          toast.show({ title: message ?? t('adminSystem.common.saved'), tone: 'success' })
        },
      },
    )
  }

  const columns: TableColumn<Row>[] = [
    {
      key: 'limit',
      header: t(`${r}.columns.limit`),
      cell: (row) => (
        <div className="flex min-w-48 flex-col gap-1">
          <span className="font-medium break-words text-foreground">{row.name}</span>
          <span className="text-xs text-muted">{t(`${r}.limiter`, { name: row.field.limiter ?? row.key })}</span>
          <div className="flex flex-wrap gap-1">
            {row.field.critical ? <Badge tone="warning">{t(`${st}.critical`)}</Badge> : null}
            {row.field.customized ? <Badge tone="neutral">{t(`${st}.customized`)}</Badge> : null}
          </div>
        </div>
      ),
    },
    { key: 'value', header: t(`${r}.columns.value`), cell: (row) => <span className="tabular-nums">{rateValue(t, row.field.value, row.field.unit)}</span> },
    { key: 'default', header: t(`${r}.columns.default`), hideBelow: 'md', cell: (row) => <span className="text-sm text-muted tabular-nums">{rateValue(t, row.field.default, row.field.unit)}</span> },
    { key: 'refusals', header: t(`${r}.columns.refusals`), align: 'right', hideBelow: 'sm', cell: (row) => <span className="tabular-nums">{row.field.refusals_24h ?? 0}</span> },
    ...(editable
      ? [
          {
            key: 'actions',
            header: <span className="sr-only">{t(`${r}.columns.actions`)}</span>,
            label: t(`${r}.columns.actions`),
            align: 'right' as const,
            cell: (row: Row) => (
              <Button size="sm" variant="secondary" icon={Pencil} onClick={() => open(row)} aria-label={`${t(`${r}.edit`)}: ${row.name}`}>
                {t(`${r}.edit`)}
              </Button>
            ),
          },
        ]
      : []),
  ]

  const field = editing?.field
  return (
    <div className="flex flex-col gap-6" data-testid="system-rate-limits">
      <PageHeader title={t(`${r}.title`)} description={t(`${r}.description`)} />
      {!editable ? <Alert tone="info">{t('adminSystem.common.readOnly')}</Alert> : null}
      <FilterBar label={t(`${r}.title`)}>
        <SearchField label={t(`${r}.search`)} value={search} onChange={setSearch} />
        <Checkbox label={t(`${r}.criticalOnly`)} checked={criticalOnly} onChange={(event) => setCriticalOnly(event.target.checked)} />
      </FilterBar>
      {query.data ? (
        <Table<Row> caption={t(`${r}.caption`)} columns={columns} rows={shown} rowKey={(row) => row.key} empty={{ icon: Gauge, title: t(`${r}.empty`) }} />
      ) : (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
      <ReasonDialog
        open={editing !== null}
        title={editing ? t(`${r}.editTitle`, { name: editing.name }) : ''}
        description={field?.critical ? t(`${st}.criticalHelp`) : undefined}
        confirmLabel={t(`${st}.save`)}
        loading={save.isPending}
        error={save.error}
        onConfirm={confirm}
        onCancel={close}
      >
        {field ? (
          <div className="flex flex-col gap-2">
            <Input
              label={t(`${r}.valueLabel`, { unit: t(`${r}.units.${field.unit ?? 'minute'}`) })}
              hint={t(`${st}.bounds`, { min: field.min, max: field.max, default: field.default })}
              type="number"
              inputMode="numeric"
              min={field.min}
              max={field.max}
              step={1}
              value={value}
              onChange={(event) => {
                setValue(event.target.value)
                setProblem(null)
              }}
              error={problem ?? undefined}
            />
            {String(field.default) !== value.trim() ? (
              <div>
                <Button type="button" variant="ghost" size="sm" icon={RotateCcw} onClick={() => setValue(String(field.default))}>
                  {t(`${st}.reset`)}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </ReasonDialog>
    </div>
  )
}
