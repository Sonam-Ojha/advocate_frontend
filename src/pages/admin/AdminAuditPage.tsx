import { Download, ScrollText, Search } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Button, Card, Dialog, EmptyState, FilterBar, Input, PageHeader, Pagination, QueryStates, SearchField, Select, Table, useToast, type TableColumn, type Tone, useFilterPanel } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { queryString, useAdminAudit } from '@/features/admin/queries'
import { AUDIT_RESULTS, type AdminAuditEntry, type AuditResult } from '@/features/admin/types'
import { formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { apiBlob, saveBlob } from '@/lib/api/client'

const RESULT_TONE: Record<AuditResult, Tone> = { succeeded: 'success', refused: 'warning', failed: 'danger' }

/**
 * Readable action name: a translation of the whole action when there is one, else "<module>: <what was done>" from the
 * module name and the action word (`support.note` → "Support: Added an internal note"), else the key itself.
 */
function useActionLabel() {
  const { t, i18n } = useTranslation()
  return (action: string) => {
    // Writes recorded by the middleware carry the route name (`api.v1.admin.<module>.<action>`); show it short.
    const short = action.replace(/^api\.v1\.(admin\.)?/, '')
    const key = `adminConsole.audit.actionNames.${short.replace(/\./g, '_')}`
    if (i18n.exists(key)) return t(key)
    const [module, ...rest] = short.split('.')
    if (rest.length === 0 || !i18n.exists(`adminConsole.modules.${module}`)) return short
    const verb = [rest.join('_'), rest[rest.length - 1]].find((candidate) => i18n.exists(`adminConsole.audit.actionVerbs.${candidate}`))
    return verb ? `${t(`adminConsole.modules.${module}`)}: ${t(`adminConsole.audit.actionVerbs.${verb}`)}` : short
  }
}

/**
 * Super Admin: the admin audit log (Phase 16) — every console write, refused request and sign-in, append-only.
 * Secrets never reach it (the server strips passwords, keys and codes). The CSV export asks for the password again.
 */
export function AdminAuditPage() {
  const filterPanel = useFilterPanel('admin-audit-page-filters')
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const [search, setSearch] = useState('')
  const [module, setModule] = useState('')
  const [result, setResult] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<AdminAuditEntry | null>(null)
  const [exporting, setExporting] = useState(false)
  const q = useDebouncedValue(search.trim())
  const filters = { search: q, module, result, from, to }
  const query = useAdminAudit({ ...filters, page })
  const actionLabel = useActionLabel()
  const language = i18n.resolvedLanguage
  const filtered = Boolean(q || module || result || from || to)
  const reset = () => setPage(1)

  const exportCsv = async () => {
    setExporting(true)
    try {
      saveBlob(await apiBlob(`/admin/audit/export${queryString(filters)}`), 'admin-audit.csv')
    } catch (error) {
      toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? '', tone: 'danger' })
    } finally {
      setExporting(false)
    }
  }

  const columns: TableColumn<AdminAuditEntry>[] = [
    { key: 'when', header: t('adminConsole.audit.table.when'), className: 'whitespace-nowrap', cell: (entry) => <span className="text-muted-strong">{formatDateTime(entry.created_at, language)}</span> },
    {
      key: 'admin',
      header: t('adminConsole.audit.table.admin'),
      cell: (entry) => (
        <div className="min-w-36">
          <p className="font-medium text-foreground">{entry.admin?.name ?? t('adminConsole.audit.system')}</p>
          {entry.admin_role ? <p className="text-xs text-muted">{roleLabel(entry.admin_role)}</p> : null}
        </div>
      ),
    },
    {
      key: 'action',
      header: t('adminConsole.audit.table.action'),
      cell: (entry) => (
        <button type="button" onClick={() => setOpen(entry)} className="text-left font-medium text-primary hover:underline">
          {actionLabel(entry.action)}
        </button>
      ),
    },
    { key: 'module', header: t('adminConsole.audit.table.module'), hideBelow: 'md', cell: (entry) => <span className="text-muted">{moduleLabel(entry.module)}</span> },
    { key: 'result', header: t('adminConsole.audit.table.result'), align: 'right', cell: (entry) => <Badge tone={RESULT_TONE[entry.result]}>{t(`adminConsole.audit.results.${entry.result}`)}</Badge> },
  ]

  function roleLabel(key: string): string {
    return i18n.exists(`adminConsole.presetRoles.${key}`) ? t(`adminConsole.presetRoles.${key}`) : key
  }

  function moduleLabel(key: string): string {
    return i18n.exists(`adminConsole.modules.${key}`) ? t(`adminConsole.modules.${key}`) : key
  }

  return (
    <div className="flex flex-col gap-6" data-testid="admin-audit">
      <PageHeader
        title={t('adminConsole.audit.title')}
        actions={
          <>
            {filterPanel.button}
            {can('audit.export') ? (
              <Button variant="secondary" icon={Download} loading={exporting} onClick={() => void exportCsv()}>
                {t('adminConsole.audit.export')}
              </Button>
            ) : null}
          </>
        }
      />
      {filterPanel.wrap(
        <FilterBar label={t('adminConsole.audit.filters')}>
          <SearchField
            label={t('adminConsole.audit.search')}
            showLabel
            value={search}
            placeholder={t('adminConsole.audit.searchPlaceholder')}
            onChange={(value) => {
              setSearch(value)
              reset()
            }}
            className="sm:col-span-2 lg:w-72"
          />
          <Select
            label={t('adminConsole.audit.table.module')}
            value={module}
            onChange={(e) => {
              setModule(e.target.value)
              reset()
            }}
          >
            <option value="">{t('adminConsole.audit.anyModule')}</option>
            {(query.data?.modules ?? []).map((value) => (
              <option key={value} value={value}>
                {moduleLabel(value)}
              </option>
            ))}
          </Select>
          <Select
            label={t('adminConsole.audit.table.result')}
            value={result}
            onChange={(e) => {
              setResult(e.target.value)
              reset()
            }}
          >
            <option value="">{t('adminConsole.anyStatus')}</option>
            {AUDIT_RESULTS.map((value) => (
              <option key={value} value={value}>
                {t(`adminConsole.audit.results.${value}`)}
              </option>
            ))}
          </Select>
          <Input
            label={t('adminConsole.from')}
            type="date"
            value={from}
            max={to || undefined}
            onChange={(e) => {
              setFrom(e.target.value)
              reset()
            }}
          />
          <Input
            label={t('adminConsole.to')}
            type="date"
            value={to}
            min={from || undefined}
            onChange={(e) => {
              setTo(e.target.value)
              reset()
            }}
          />
        </FilterBar>
      )}

      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState icon={filtered ? Search : ScrollText} title={t(filtered ? 'adminConsole.noMatchTitle' : 'adminConsole.audit.emptyTitle')} description={t(filtered ? 'adminConsole.noMatch' : 'adminConsole.audit.empty')} />
        </Card>
      ) : (
        <Table<AdminAuditEntry>
          caption={t('adminConsole.audit.title')}
          columns={columns}
          rows={query.data.items}
          rowKey={(row) => row.uuid}
          footer={
            <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
          }
        />
      )}

      {open ? (
        <Dialog open size="lg" variant="drawer" title={actionLabel(open.action)} description={formatDateTime(open.created_at, language)} closeLabel={t('ui.close')} onClose={() => setOpen(null)}>
          <EntryDetails entry={open} moduleLabel={moduleLabel} roleLabel={roleLabel} />
        </Dialog>
      ) : null}
    </div>
  )
}

function EntryDetails({ entry, moduleLabel, roleLabel }: { entry: AdminAuditEntry; moduleLabel: (key: string) => string; roleLabel: (key: string) => string }) {
  const { t } = useTranslation()
  const before = entry.changes?.before ?? {}
  const after = entry.changes?.after ?? {}
  const fields = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])]
  const facts: [string, string | null][] = [
    [t('adminConsole.audit.table.admin'), entry.admin ? `${entry.admin.name}${entry.admin.email ? ` · ${entry.admin.email}` : ''}` : t('adminConsole.audit.system')],
    [t('adminConsole.audit.role'), entry.admin_role ? roleLabel(entry.admin_role) : entry.admin_level],
    [t('adminConsole.audit.table.module'), moduleLabel(entry.module)],
    [t('adminConsole.audit.target'), entry.target_type ? `${entry.target_type}${entry.target_uuid ? ` · ${entry.target_uuid}` : ''}` : null],
    [t('adminConsole.audit.table.result'), t(`adminConsole.audit.results.${entry.result}`)],
    [t('adminConsole.reason'), entry.reason],
    [t('adminConsole.audit.ip'), entry.ip_address],
    [t('adminConsole.audit.requestId'), entry.request_id],
  ]
  return (
    <div className="flex flex-col gap-5" data-testid="audit-entry">
      <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,10rem)_minmax(0,1fr)]">
        {facts
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="font-medium text-muted-strong">{label}</dt>
              <dd className="break-words text-foreground">{value}</dd>
            </div>
          ))}
      </dl>
      {fields.length > 0 ? (
        <div className="overflow-x-auto rounded-card border border-border">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">{t('adminConsole.audit.changes')}</caption>
            <thead className="bg-surface-muted text-xs text-muted-strong">
              <tr>
                <th scope="col" className="px-3 py-2 font-semibold">
                  {t('adminConsole.audit.field')}
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  {t('adminConsole.audit.before')}
                </th>
                <th scope="col" className="px-3 py-2 font-semibold">
                  {t('adminConsole.audit.after')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {fields.map((field) => (
                <tr key={field}>
                  <th scope="row" className="px-3 py-2 align-top font-medium text-foreground">
                    {field}
                  </th>
                  <td className="px-3 py-2 align-top break-words text-muted">{show(before?.[field])}</td>
                  <td className="px-3 py-2 align-top break-words text-foreground">{show(after?.[field])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
    </div>
  )
}

/** A recorded value as plain text (rendered as a text node; never HTML). */
function show(value: unknown): string {
  if (value === undefined || value === null || value === '') return '—'
  if (Array.isArray(value)) return value.map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item))).join(', ')
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}
