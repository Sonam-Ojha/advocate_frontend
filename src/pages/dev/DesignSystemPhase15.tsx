import { Sparkles } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  BarChart,
  BottomSheet,
  Breadcrumbs,
  Button,
  Card,
  CardBody,
  CardHeader,
  ConfirmDialog,
  DonutChart,
  Drawer,
  ErrorState,
  FileUpload,
  FloatingActionButton,
  LineChart,
  PermissionDenied,
  ProgressBar,
  SearchField,
  SkeletonCard,
  SkeletonTable,
  SubscriptionRestricted,
  Table,
  useToast,
  type SortState,
} from '@/components/ui'

type Row = { id: string; name: string; count: number }
const rows: Row[] = [
  { id: '1', name: 'Alpha', count: 12 },
  { id: '2', name: 'Beta', count: 7 },
  { id: '3', name: 'Gamma', count: 21 },
]

/**
 * Phase 15 shared components (development only): toasts, drawer, bottom sheet, confirm dialog,
 * table, search field, file upload, states, skeleton presets, charts, progress, breadcrumbs and the
 * floating action button. Sample values only.
 */
export function DesignSystemPhase15() {
  const { t } = useTranslation()
  const toast = useToast()
  const [drawer, setDrawer] = useState(false)
  const [sheet, setSheet] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [search, setSearch] = useState('')
  const [files, setFiles] = useState<File[]>([])
  const [sort, setSort] = useState<SortState>({ key: 'name', direction: 'asc' })
  const sorted = [...rows].sort((a, b) => {
    const value = sort.key === 'count' ? a.count - b.count : a.name.localeCompare(b.name)
    return sort.direction === 'asc' ? value : -value
  })

  return (
    <div className="flex flex-col gap-6" data-testid="design-system-phase15">
      <Card>
        <CardHeader title={t('designSystem.overlays')} description={t('designSystem.overlaysHint')} />
        <CardBody className="flex flex-wrap gap-3">
          <Button onClick={() => toast.show({ title: t('designSystem.sampleLabel'), description: t('designSystem.sampleHint'), tone: 'success' })}>Toast</Button>
          <Button variant="secondary" onClick={() => toast.show({ title: t('designSystem.sampleError'), tone: 'danger' })}>
            Toast (danger)
          </Button>
          <Button variant="secondary" onClick={() => setDrawer(true)}>
            Drawer
          </Button>
          <Button variant="secondary" onClick={() => setSheet(true)}>
            BottomSheet
          </Button>
          <Button variant="danger" onClick={() => setConfirm(true)}>
            ConfirmDialog
          </Button>
        </CardBody>
      </Card>
      <Drawer open={drawer} onClose={() => setDrawer(false)} title={t('designSystem.sampleLabel')} closeLabel={t('ui.close')}>
        <p className="text-sm text-muted">{t('designSystem.sampleHint')}</p>
      </Drawer>
      <BottomSheet open={sheet} onClose={() => setSheet(false)} title={t('designSystem.sampleLabel')} closeLabel={t('ui.close')}>
        <p className="text-sm text-muted">{t('designSystem.sampleHint')}</p>
      </BottomSheet>
      <ConfirmDialog
        open={confirm}
        title={t('designSystem.sampleLabel')}
        description={t('designSystem.sampleHint')}
        confirmLabel="Delete"
        tone="danger"
        onConfirm={() => setConfirm(false)}
        onCancel={() => setConfirm(false)}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('designSystem.inputs')} />
          <CardBody className="flex flex-col gap-4">
            <SearchField label={t('designSystem.sampleLabel')} placeholder="…" value={search} onChange={setSearch} showLabel />
            <FileUpload label={t('designSystem.sampleLabel')} files={files} onChange={setFiles} allowed={['pdf', 'jpg', 'png']} maxMb={10} />
            <ProgressBar value={3} max={5} label={t('designSystem.sampleLabel')} />
            <Breadcrumbs
              items={[
                { label: 'Dashboard', to: '/design-system' },
                { label: 'Cases', to: '/design-system' },
              ]}
            />
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t('designSystem.tables')} />
          <CardBody>
            <Table<Row>
              caption={t('designSystem.tables')}
              rows={sorted}
              rowKey={(row) => row.id}
              sort={sort}
              onSortChange={setSort}
              columns={[
                { key: 'name', header: 'Name', cell: (row) => row.name, sortable: true },
                { key: 'count', header: 'Count', cell: (row) => row.count, sortable: true, align: 'right' },
              ]}
            />
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader title={t('designSystem.charts')} />
        <CardBody className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <BarChart title="Bar" data={rows.map((row) => ({ label: row.name, value: row.count }))} />
          <LineChart title="Line / area" area labels={['Jan', 'Feb', 'Mar', 'Apr']} series={[{ name: 'Sample', values: [3, 8, 5, 12] }]} />
          <DonutChart title="Donut" data={rows.map((row, index) => ({ label: row.name, value: row.count, tone: (['primary', 'success', 'warning'] as const)[index] }))} />
        </CardBody>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <ErrorState onRetry={() => undefined} />
        <PermissionDenied />
        <SubscriptionRestricted />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SkeletonCard />
        <SkeletonTable rows={3} label={t('ui.table.loading')} />
      </div>

      <FloatingActionButton icon={Sparkles} label={t('designSystem.sampleLabel')} onClick={() => toast.show({ title: t('designSystem.sampleLabel') })} extended />
    </div>
  )
}
