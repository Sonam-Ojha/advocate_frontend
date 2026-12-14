import { ChevronRight, FilePlus2, Receipt, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ButtonLink, Card, EmptyState, Input, PageHeader, Pagination, SearchField, Select } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { FeeStatusBadge, FinanceNav, FinanceState } from '@/features/finance/components'
import { formatMoney } from '@/features/finance/format'
import { useFees } from '@/features/finance/queries'
import { FEE_FILTERS, type FeeFilter } from '@/features/finance/types'
import { ListToolbar } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { useDebouncedValue, useListParams } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

const KEYS = ['q', 'status', 'client', 'case', 'from', 'to'] as const

/** Advocate: client fee records and invoices, with search, status and date filters. */
export function FeesPage() {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const { can } = useCurrentPractice()
  const { values, page, set, setPage } = useListParams(KEYS)
  const [search, setSearch] = useState(values.q)
  const q = useDebouncedValue(search)
  useEffect(() => {
    if (q !== values.q) set('q', q)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [q])

  const query = useFees({
    q: values.q,
    status: values.status as FeeFilter | '',
    client: values.client,
    case: values.case,
    from: values.from,
    to: values.to,
    page,
  })
  const data = query.data
  const manage = can('finances.manage') && (data?.can_manage ?? true)
  const filtered = Boolean(values.q || values.status || values.client || values.case || values.from || values.to)
  const addTo = paths.advocate.newFee({ client: values.client || undefined, caseUuid: values.case || undefined })

  return (
    <div className="flex flex-col gap-6" data-testid="fees-page">
      <PageHeader
        title={t('finance.fees.title')}
        description={t('finance.fees.description')}
        actions={
          manage && data ? (
            <ButtonLink to={addTo} icon={FilePlus2}>
              {t('finance.fees.add')}
            </ButtonLink>
          ) : undefined
        }
      />
      <FinanceNav />

      <ListToolbar>
        <SearchField
          label={t('finance.fees.search')}
          showLabel
          placeholder={t('finance.fees.searchPlaceholder')}
          value={search}
          onChange={setSearch}
          className="sm:col-span-2 lg:min-w-72 lg:flex-1"
        />
        <Select label={t('finance.fees.statusFilter')} value={values.status} onChange={(event) => set('status', event.target.value)}>
          <option value="">{t('finance.fees.anyStatus')}</option>
          {FEE_FILTERS.map((status) => (
            <option key={status} value={status}>
              {t(`finance.status.${status}`)}
            </option>
          ))}
        </Select>
        <Input type="date" label={t('finance.filters.from')} value={values.from} onChange={(event) => set('from', event.target.value)} />
        <Input type="date" label={t('finance.filters.to')} value={values.to} onChange={(event) => set('to', event.target.value)} />
      </ListToolbar>

      {values.client || values.case ? (
        <p className="text-sm text-muted-strong">
          {t(values.case ? 'finance.fees.onlyCase' : 'finance.fees.onlyClient')}{' '}
          <Link to={paths.advocate.fees} className="font-medium text-primary hover:underline">
            {t('finance.fees.showAll')}
          </Link>
        </p>
      ) : null}

      {!data ? <FinanceState query={query} skeleton="table" /> : null}

      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            filtered ? (
              <EmptyState icon={Search} title={t('finance.fees.noMatchesTitle')} description={t('practice.noMatches')} />
            ) : (
              <EmptyState
                icon={Receipt}
                title={t('finance.fees.emptyTitle')}
                description={t('finance.fees.emptyDescription')}
                action={
                  manage ? (
                    <ButtonLink to={addTo} icon={FilePlus2}>
                      {t('finance.fees.add')}
                    </ButtonLink>
                  ) : undefined
                }
              />
            )
          ) : (
            <>
              <div
                aria-hidden
                className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1.5rem] gap-4 border-b border-border bg-surface-muted px-5 py-3 text-xs font-semibold tracking-wide text-muted-strong uppercase md:grid"
              >
                <span>{t('finance.fees.columnFee')}</span>
                <span>{t('finance.fees.columnClient')}</span>
                <span>{t('finance.fees.columnDue')}</span>
                <span className="text-right">{t('finance.fees.columnTotal')}</span>
                <span className="text-right">{t('finance.fees.columnBalance')}</span>
                <span />
              </div>
              <ul className="divide-y divide-border" aria-label={t('finance.fees.title')}>
                {data.items.map((fee) => {
                  const money = (minor: number) => formatMoney(minor, fee.currency, language)
                  return (
                    <li key={fee.uuid}>
                      <Link
                        to={paths.advocate.fee(fee.uuid)}
                        className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-surface-muted focus-visible:bg-primary-soft focus-visible:outline-none md:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_1.5rem]"
                      >
                        <span className="min-w-0">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-medium text-foreground">{fee.title}</span>
                            <FeeStatusBadge fee={fee} />
                          </span>
                          <span className="block truncate text-xs text-muted">
                            {[fee.number ?? t('finance.fees.noNumber'), fee.case?.title].filter(Boolean).join(' · ')}
                            <span className="md:hidden"> · {fee.client?.name}</span>
                          </span>
                        </span>
                        <span className="hidden truncate text-sm text-foreground md:block">{fee.client?.name ?? '—'}</span>
                        <span className="hidden text-sm text-foreground md:block">{fee.due_date ? formatDate(fee.due_date, language) : '—'}</span>
                        <span className="hidden text-right text-sm text-foreground tabular-nums md:block">{money(fee.total_minor)}</span>
                        <span className="text-right text-sm font-semibold text-foreground tabular-nums">
                          {fee.status === 'issued' ? money(fee.balance_minor) : money(fee.total_minor)}
                          <span className="block text-xs font-normal text-muted md:hidden">
                            {fee.status === 'issued' ? t('finance.fees.columnBalance') : t('finance.fees.columnTotal')}
                          </span>
                        </span>
                        <ChevronRight size={18} className="hidden text-muted md:block" aria-hidden />
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </>
          )}
        </Card>
      ) : null}

      {data ? (
        <Pagination
          page={data.pagination.page}
          lastPage={data.pagination.last_page}
          total={data.pagination.total}
          perPage={data.pagination.per_page}
          onChange={setPage}
        />
      ) : null}
    </div>
  )
}
