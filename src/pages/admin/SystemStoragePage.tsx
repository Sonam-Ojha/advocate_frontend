import { FileText, HardDrive, ScanSearch, ScrollText } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BarChart, Button, Card, CardBody, CardHeader, PageHeader, QueryStates, StatCard, Table, useToast, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useControlWrite } from '@/features/admin/control/queries'
import { formatBytes } from '@/features/admin/system/format'
import { useSystemStorage } from '@/features/admin/system/queries'
import { SystemSettingsForm } from '@/features/admin/system/SettingsForm'
import type { StoragePayload, StorageScan } from '@/features/admin/system/types'
import { formatDateTime } from '@/features/dashboard/format'

type AreaRow = { area: string; files: number; bytes: number }
type PracticeRow = StoragePayload['largest_practices'][number]
type DiskRow = { disk: string } & StorageScan['disks'][string]

/**
 * Super Admin: storage (Phase 19, D10, docs/SYSTEM_OPERATIONS.md). Volume space, recorded totals by area, the largest practices by
 * document storage (names and counts only), the log folder and the last scan (orphans / missing files; nothing is deleted). The upload
 * limits (D6) are edited here too. `system.view`; scanning and saving need `system.edit`.
 */
export function SystemStoragePage() {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const query = useSystemStorage()
  const scan = useControlWrite(() => ({ path: '/admin/system/storage/scan', method: 'POST' }))
  const s = 'adminSystem.storage'
  const lang = i18n.resolvedLanguage
  const bytes = (value: number | null | undefined) => (value === null || value === undefined ? t('adminSystem.common.notMeasured') : formatBytes(value, lang))
  const data = query.data

  const areaRows: AreaRow[] = data ? Object.entries(data.areas).map(([area, value]) => ({ area, ...value })) : []
  const areaName = (area: string) => t(`${s}.areas.${area}`, { defaultValue: area })
  const lastScan = data?.last_scan ?? null
  const diskRows: DiskRow[] = lastScan ? Object.entries(lastScan.disks).map(([disk, value]) => ({ disk, ...value })) : []

  const areaColumns: TableColumn<AreaRow>[] = [
    { key: 'area', header: t(`${s}.areaColumns.area`), cell: (row) => areaName(row.area) },
    { key: 'files', header: t(`${s}.areaColumns.files`), align: 'right', cell: (row) => <span className="tabular-nums">{row.files}</span> },
    { key: 'size', header: t(`${s}.areaColumns.size`), align: 'right', cell: (row) => <span className="tabular-nums">{bytes(row.bytes)}</span> },
  ]
  const practiceColumns: TableColumn<PracticeRow>[] = [
    { key: 'name', header: t(`${s}.largestColumns.name`), cell: (row) => <span className="break-words">{row.name}</span> },
    { key: 'documents', header: t(`${s}.largestColumns.documents`), align: 'right', hideBelow: 'sm', cell: (row) => <span className="tabular-nums">{row.documents}</span> },
    { key: 'versions', header: t(`${s}.largestColumns.versions`), align: 'right', hideBelow: 'md', cell: (row) => <span className="tabular-nums">{row.versions}</span> },
    { key: 'size', header: t(`${s}.largestColumns.size`), align: 'right', cell: (row) => <span className="tabular-nums">{bytes(row.bytes)}</span> },
  ]
  const diskColumns: TableColumn<DiskRow>[] = [
    { key: 'disk', header: t(`${s}.scanColumns.disk`), cell: (row) => <code className="text-xs">{row.disk}</code> },
    {
      key: 'files',
      header: t(`${s}.scanColumns.files`),
      align: 'right',
      cell: (row) => (row.error ? <span className="text-xs text-danger-strong">{t(`${s}.scanError`, { code: row.error })}</span> : <span className="tabular-nums">{row.files}</span>),
    },
    { key: 'orphans', header: t(`${s}.scanColumns.orphans`), align: 'right', cell: (row) => <span className="tabular-nums">{row.orphans}</span> },
    { key: 'orphanSize', header: t(`${s}.scanColumns.orphanSize`), align: 'right', hideBelow: 'sm', cell: (row) => <span className="tabular-nums">{bytes(row.orphan_bytes)}</span> },
    { key: 'missing', header: t(`${s}.scanColumns.missing`), align: 'right', cell: (row) => <span className="tabular-nums">{row.missing}</span> },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="system-storage">
      <PageHeader title={t(`${s}.title`)} description={t(`${s}.description`)} />
      {!data ? (
        <QueryStates skeleton="dashboard" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <StatCard
              icon={HardDrive}
              tone={data.volume && data.volume.free_percent < 15 ? 'warning' : 'primary'}
              label={t(`${s}.volume`)}
              value={<span className="text-lg">{data.volume ? t(`${s}.volumeValue`, { free: bytes(data.volume.free_bytes), total: bytes(data.volume.total_bytes) }) : t(`${s}.volumeUnknown`)}</span>}
              footer={data.volume ? t(`${s}.freePercent`, { value: data.volume.free_percent }) : undefined}
            />
            <StatCard icon={FileText} tone="neutral" label={t(`${s}.recorded`)} value={<span className="text-lg">{bytes(data.total_bytes)}</span>} />
            <StatCard icon={ScrollText} tone="neutral" label={t(`${s}.logs`)} value={<span className="text-lg">{bytes(data.logs_bytes)}</span>} />
          </div>

          <section aria-labelledby="areas-heading" className="flex flex-col gap-3">
            <h2 id="areas-heading" className="text-lg font-semibold text-foreground">
              {t(`${s}.areasTitle`)}
            </h2>
            {areaRows.some((row) => row.bytes > 0) ? (
              <Card>
                <CardBody>
                  <BarChart
                    title={t(`${s}.chartTitle`)}
                    data={areaRows.filter((row) => row.bytes > 0).map((row) => ({ label: areaName(row.area), value: row.bytes }))}
                    format={(value) => formatBytes(value, lang)}
                  />
                </CardBody>
              </Card>
            ) : null}
            <Table<AreaRow> caption={t(`${s}.areasCaption`)} columns={areaColumns} rows={areaRows} rowKey={(row) => row.area} />
          </section>

          <section aria-labelledby="largest-heading" className="flex flex-col gap-3">
            <h2 id="largest-heading" className="text-lg font-semibold text-foreground">
              {t(`${s}.largestTitle`)}
            </h2>
            <Table<PracticeRow>
              caption={t(`${s}.largestCaption`)}
              columns={practiceColumns}
              rows={data.largest_practices}
              rowKey={(row) => `${row.name}-${data.largest_practices.indexOf(row)}`}
              empty={{ title: t(`${s}.largestEmpty`) }}
            />
          </section>

          <Card data-testid="storage-scan">
            <CardHeader
              title={t(`${s}.scanTitle`)}
              description={t(`${s}.scanHelp`)}
              action={
                can('system.edit') ? (
                  <Button
                    size="sm"
                    icon={ScanSearch}
                    loading={scan.isPending}
                    onClick={() => scan.mutate(undefined, { onSuccess: ({ message }) => toast.show({ title: message ?? t(`${s}.scanned`), tone: 'success' }) })}
                  >
                    {t(`${s}.scanNow`)}
                  </Button>
                ) : undefined
              }
            />
            <CardBody className="flex flex-col gap-3">
              {lastScan ? (
                <>
                  <p className="text-sm text-muted-strong">
                    {t(`${s}.lastScan`, { date: formatDateTime(lastScan.scanned_at, lang) })} ·{' '}
                    {t(`${s}.scanTotals`, { orphans: lastScan.orphans, size: bytes(lastScan.orphan_bytes), missing: lastScan.missing })}
                  </p>
                  <Table<DiskRow> caption={t(`${s}.scanCaption`)} columns={diskColumns} rows={diskRows} rowKey={(row) => row.disk} />
                </>
              ) : (
                <p className="text-sm text-muted">{t(`${s}.noScan`)}</p>
              )}
            </CardBody>
          </Card>
        </>
      )}
      <SystemSettingsForm group="uploads" title={t(`${s}.uploadsTitle`)} help={t(`${s}.uploadsHelp`)} fields={['documents', 'chat', 'photo', 'verification', 'support']} unit={t('adminSystem.settings.unitMb')} />
    </div>
  )
}
