import { Ban, PencilLine, Plus, Receipt, Wallet } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Badge,
  BarChart,
  Button,
  Card,
  CardBody,
  CardHeader,
  FilterBar,
  PageHeader,
  Pagination,
  QueryStates,
  SearchField,
  Select,
  StatCard,
  Table,
  type TableColumn,
} from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { AdminActionDialog } from '@/features/admin/people/components'
import { DateRangeInputs, ExportButton, FigureBadge, NotAvailable, RangeNote } from '@/features/admin/business/components'
import { ExpenseFormDialog } from '@/features/admin/business/ExpenseForm'
import { formatCount, formatMinor, lastMonths, longDate, monthLabel } from '@/features/admin/business/format'
import { useDateRange } from '@/features/admin/business/hooks'
import { downloadExpensesCsv, useExpenseSummary, useExpenses } from '@/features/admin/business/queries'
import { EXPENSE_CATEGORIES, type BusinessExpense, type ExpenseStatusFilter, type ExpenseSummary } from '@/features/admin/business/types'
import { useDebouncedValue } from '@/features/practice/hooks'

const STATUSES: ExpenseStatusFilter[] = ['active', 'voided', 'all']

type Panel = { kind: 'add' } | { kind: 'replace'; expense: BusinessExpense } | { kind: 'void'; expense: BusinessExpense }

/**
 * Super Admin: platform business expenses (Phase 17, D17, §22; docs/BUSINESS_ANALYTICS.md §6) — separate from advocates' own
 * finances. Filters, monthly totals per category, record, void with a reason and correct (replace) — entries are never
 * edited or deleted, voided ones stay visible and marked. CSV export needs `expenses.export` and a fresh password.
 */
export function BusinessExpensesPage() {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const dates = useDateRange(() => lastMonths(12))
  const [category, setCategory] = useState('')
  const [status, setStatus] = useState<ExpenseStatusFilter>('active')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [panel, setPanel] = useState<Panel | null>(null)
  const q = useDebouncedValue(search.trim())
  const listFilters = { ...dates.applied, category, status, search: q }
  const list = useExpenses({ ...listFilters, page })
  const summary = useExpenseSummary({ ...dates.applied, category })
  const editable = can('expenses.edit')
  const categories = list.data?.categories ?? EXPENSE_CATEGORIES.map((value) => ({ value, label: t(`adminBusiness.categories.${value}`) }))
  const currency = list.data?.currency ?? summary.data?.currency ?? 'INR'
  const resetPage = <T,>(set: (value: T) => void) => (value: T) => {
    set(value)
    setPage(1)
  }

  return (
    <div className="flex flex-col gap-6" data-testid="admin-expenses">
      <PageHeader
        title={t('adminBusiness.expenses.title')}
        description={t('adminBusiness.expenses.description')}
        actions={
          <div className="flex flex-wrap gap-2">
            {can('expenses.export') ? <ExportButton testId="export-expenses" onExport={() => downloadExpensesCsv(listFilters)} /> : null}
            {editable ? (
              <Button icon={Plus} onClick={() => setPanel({ kind: 'add' })}>
                {t('adminBusiness.expenses.add')}
              </Button>
            ) : null}
          </div>
        }
      />

      <FilterBar label={t('adminBusiness.filters.label')}>
        <DateRangeInputs
          range={dates.range}
          invalid={dates.invalid}
          onChange={(field, value) => {
            dates.change(field, value)
            setPage(1)
          }}
        />
        <Select label={t('adminBusiness.expenses.category')} value={category} onChange={(e) => resetPage(setCategory)(e.target.value)}>
          <option value="">{t('adminBusiness.expenses.allCategories')}</option>
          {categories.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </Select>
        <Select label={t('adminBusiness.expenses.status')} value={status} onChange={(e) => resetPage(setStatus)(e.target.value as ExpenseStatusFilter)}>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`adminBusiness.expenses.statuses.${value}`)}
            </option>
          ))}
        </Select>
        <SearchField label={t('adminBusiness.expenses.search')} showLabel value={search} placeholder={t('adminBusiness.expenses.searchPlaceholder')} onChange={resetPage(setSearch)} />
      </FilterBar>

      {summary.data ? (
        <SummarySection data={summary.data} />
      ) : (
        <QueryStates skeleton="cards" isPending={summary.isPending} isError={summary.isError} error={summary.error} onRetry={() => void summary.refetch()} />
      )}

      {list.data ? (
        <ExpenseTable
          rows={list.data.items}
          editable={editable}
          onVoid={(expense) => setPanel({ kind: 'void', expense })}
          onReplace={(expense) => setPanel({ kind: 'replace', expense })}
          footer={
            <Pagination
              page={list.data.pagination.page}
              lastPage={list.data.pagination.last_page}
              total={list.data.pagination.total}
              perPage={list.data.pagination.per_page}
              onChange={setPage}
            />
          }
        />
      ) : (
        <QueryStates skeleton="table" isPending={list.isPending} isError={list.isError} error={list.error} onRetry={() => void list.refetch()} />
      )}

      {panel?.kind === 'add' ? <ExpenseFormDialog categories={categories} currency={currency} onClose={() => setPanel(null)} /> : null}
      {panel?.kind === 'replace' ? <ExpenseFormDialog categories={categories} currency={currency} replacing={panel.expense} onClose={() => setPanel(null)} /> : null}
      {panel?.kind === 'void' ? (
        <AdminActionDialog
          title={t('adminBusiness.expenses.voidTitle')}
          description={t('adminBusiness.expenses.voidHint', {
            amount: formatMinor(panel.expense.amount_minor, panel.expense.currency, i18n.resolvedLanguage),
            date: longDate(panel.expense.spent_on, i18n.resolvedLanguage),
          })}
          path={`/admin/expenses/${panel.expense.uuid}/void`}
          fields={[{ name: 'reason', label: t('adminConsole.reason'), required: true, minLength: 3, maxLength: 500 }]}
          confirmLabel={t('adminBusiness.expenses.void')}
          danger
          onClose={() => setPanel(null)}
        />
      ) : null}
    </div>
  )
}

function SummarySection({ data }: { data: ExpenseSummary }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const money = (minor: number) => formatMinor(minor, data.currency, lang)
  const entries = data.by_month.reduce((sum, m) => sum + m.entries, 0)
  const used = data.by_category.filter((c) => c.total_minor > 0)
  return (
    <>
      <RangeNote range={data.range}>
        <FigureBadge label="recorded" />
      </RangeNote>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2" data-testid="expense-summary">
        <StatCard icon={Wallet} tone="danger" label={t('adminBusiness.expenses.total')} value={money(data.total_minor)} footer={t('adminBusiness.expenses.entries', { value: formatCount(entries, lang) })} />
        <StatCard
          icon={Receipt}
          tone="accent"
          label={t('adminBusiness.expenses.monthlyAverage')}
          value={money(data.by_month.length > 0 ? Math.round(data.total_minor / data.by_month.length) : 0)}
          footer={t('adminBusiness.expenses.months', { value: formatCount(data.by_month.length, lang) })}
        />
      </div>
      {data.other_currencies.length > 0 ? (
        <p className="text-xs text-muted-strong" data-testid="expense-other-currencies">
          {t('adminBusiness.expenses.otherCurrencies', {
            list: data.other_currencies.map((c) => formatMinor(c.total_minor, c.currency, lang)).join(', '),
          })}
        </p>
      ) : null}
      {data.total_minor === 0 ? (
        <NotAvailable testId="expenses-empty">{t('adminBusiness.expenses.noneInRange')}</NotAvailable>
      ) : (
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
          <Card>
            <CardBody className="pt-5 sm:pt-6">
              <BarChart
                title={t('adminBusiness.expenses.monthlyTotals')}
                format={money}
                data={data.by_month.map((m) => ({ label: monthLabel(m.month, lang), value: m.total_minor, tone: 'danger' as const }))}
              />
            </CardBody>
          </Card>
          <Card data-testid="expense-categories">
            <CardHeader title={t('adminBusiness.expenses.byCategory')} />
            <CardBody>
              <ul className="flex flex-col divide-y divide-border">
                {used.map((c) => (
                  <li key={c.category} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2 text-sm">
                    <span className="min-w-0 basis-full text-foreground sm:flex-1 sm:basis-auto">{c.label}</span>
                    <span className="font-semibold text-foreground tabular-nums">{money(c.total_minor)}</span>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>
      )}
    </>
  )
}

function ExpenseTable({
  rows,
  editable,
  onVoid,
  onReplace,
  footer,
}: {
  rows: BusinessExpense[]
  editable: boolean
  onVoid: (expense: BusinessExpense) => void
  onReplace: (expense: BusinessExpense) => void
  footer: ReactNode
}) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const columns: TableColumn<BusinessExpense>[] = [
    { key: 'date', header: t('adminBusiness.expenses.date'), className: 'whitespace-nowrap', cell: (row) => <span className="text-muted-strong">{longDate(row.spent_on, lang)}</span> },
    {
      key: 'category',
      header: t('adminBusiness.expenses.category'),
      cell: (row) => (
        <div className="flex min-w-32 flex-col items-start gap-1">
          <span className="text-foreground">{row.category_label}</span>
          {row.voided ? (
            <Badge tone="danger" data-testid={`voided-${row.uuid}`}>
              {t('adminBusiness.expenses.voided')}
            </Badge>
          ) : null}
          {row.replaces ? <Badge tone="primary">{t('adminBusiness.expenses.correction')}</Badge> : null}
        </div>
      ),
    },
    {
      key: 'amount',
      header: t('adminBusiness.expenses.amount'),
      align: 'right',
      cell: (row) => <span className={row.voided ? 'text-muted line-through' : 'font-semibold text-foreground'}>{formatMinor(row.amount_minor, row.currency, lang)}</span>,
    },
    {
      key: 'vendor',
      header: t('adminBusiness.expenses.vendor'),
      hideBelow: 'md',
      cell: (row) => (
        <div className="max-w-xs text-sm">
          <p className="break-words text-foreground">{row.vendor ?? '—'}</p>
          {row.reference ? <p className="text-xs break-words text-muted">{t('adminBusiness.expenses.referenceLine', { reference: row.reference })}</p> : null}
          {row.notes ? <p className="text-xs break-words text-muted">{row.notes}</p> : null}
        </div>
      ),
    },
    {
      key: 'recorded',
      header: t('adminBusiness.expenses.recordedBy'),
      hideBelow: 'lg',
      cell: (row) => (
        <div className="max-w-xs text-xs text-muted">
          <p>{row.created_by?.name ?? '—'}</p>
          {row.voided ? (
            <p className="break-words text-danger-strong">
              {t('adminBusiness.expenses.voidedLine', { name: row.voided_by?.name ?? '—', reason: row.void_reason ?? '' })}
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'actions',
      header: <span className="sr-only">{t('adminBusiness.actions')}</span>,
      align: 'right',
      cell: (row) =>
        editable && !row.voided ? (
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="ghost" icon={PencilLine} aria-label={t('adminBusiness.expenses.correctFor', { date: longDate(row.spent_on, lang) })} onClick={() => onReplace(row)}>
              {t('adminBusiness.expenses.correct')}
            </Button>
            <Button size="sm" variant="ghost" icon={Ban} aria-label={t('adminBusiness.expenses.voidFor', { date: longDate(row.spent_on, lang) })} onClick={() => onVoid(row)}>
              {t('adminBusiness.expenses.void')}
            </Button>
          </div>
        ) : null,
    },
  ]
  return (
    <section aria-labelledby="expense-list-heading" className="flex min-w-0 flex-col gap-3" data-testid="expense-list">
      <h2 id="expense-list-heading" className="text-lg font-semibold text-foreground">
        {t('adminBusiness.expenses.list')}
      </h2>
      <Table<BusinessExpense>
        caption={t('adminBusiness.expenses.list')}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.uuid}
        empty={{ icon: Receipt, title: t('adminBusiness.expenses.emptyTitle'), description: t('adminBusiness.expenses.emptyDescription') }}
        footer={footer}
      />
    </section>
  )
}
