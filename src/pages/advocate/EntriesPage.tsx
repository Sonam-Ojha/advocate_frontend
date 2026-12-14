import { ArrowDownCircle, ArrowUpCircle, ChevronRight, Paperclip, Search, Wallet } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ButtonLink, Card, EmptyState, Input, PageHeader, Pagination, SearchField, SegmentedControl, Select } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { FinanceNav, FinanceState } from '@/features/finance/components'
import { categoryLabel, formatMoney } from '@/features/finance/format'
import { useEntries, useFinanceCategories } from '@/features/finance/queries'
import type { FinanceCategory, FinanceDirection } from '@/features/finance/types'
import { ListToolbar } from '@/features/practice/components'
import { formatDate } from '@/features/practice/format'
import { useDebouncedValue, useListParams } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

const KEYS = ['direction', 'category', 'q', 'from', 'to'] as const

/**
 * Advocate: other income and expenses (court fees, documentation, travel, clerk, office and the
 * practice's own categories). Client fee income is not typed here: it comes from recorded payments.
 */
export function EntriesPage() {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const { can } = useCurrentPractice()
  const { values, page, set, setPage } = useListParams(KEYS, { direction: 'expense' })
  const direction: FinanceDirection = values.direction === 'income' ? 'income' : 'expense'
  const [search, setSearch] = useState(values.q)
  const q = useDebouncedValue(search)
  useEffect(() => {
    if (q !== values.q) set('q', q)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [q])

  // The category filter holds a built-in key or "c:<uuid>" for one of the practice's own.
  const custom = values.category.startsWith('c:') ? values.category.slice(2) : ''
  const query = useEntries({
    direction,
    category: custom ? '' : (values.category as FinanceCategory | ''),
    custom_category: custom,
    q: values.q,
    from: values.from,
    to: values.to,
    page,
  })
  const categories = useFinanceCategories(Boolean(query.data))
  const data = query.data
  const manage = can('finances.manage') && (data?.can_manage ?? true)
  const filtered = Boolean(values.q || values.category || values.from || values.to)
  const currency = data?.items[0]?.currency ?? 'INR'

  return (
    <div className="flex flex-col gap-6" data-testid="entries-page">
      <PageHeader
        title={t('finance.entries.title')}
        description={t('finance.entries.description')}
        actions={
          manage && data ? (
            <>
              <ButtonLink to={paths.advocate.newEntry('income')} variant="secondary" icon={ArrowDownCircle}>
                {t('finance.entries.addIncome')}
              </ButtonLink>
              <ButtonLink to={paths.advocate.newEntry('expense')} icon={ArrowUpCircle}>
                {t('finance.entries.addExpense')}
              </ButtonLink>
            </>
          ) : undefined
        }
      />
      <FinanceNav />

      <SegmentedControl
        label={t('finance.entries.direction')}
        className="max-w-md"
        value={direction}
        onChange={(value) => {
          set('category', '')
          set('direction', value)
        }}
        options={[
          { value: 'expense', label: t('finance.entries.expenses'), icon: ArrowUpCircle },
          { value: 'income', label: t('finance.entries.otherIncome'), icon: ArrowDownCircle },
        ]}
      />

      <ListToolbar>
        <SearchField
          label={t('finance.entries.search')}
          showLabel
          placeholder={t('finance.entries.searchPlaceholder')}
          value={search}
          onChange={setSearch}
          className="sm:col-span-2 lg:min-w-72 lg:flex-1"
        />
        <Select label={t('finance.entries.category')} value={values.category} onChange={(event) => set('category', event.target.value)}>
          <option value="">{t('finance.entries.anyCategory')}</option>
          {(categories.data?.built_in[direction] ?? []).map((category) => (
            <option key={category} value={category}>
              {t(`finance.categories.${category}`)}
            </option>
          ))}
          {(categories.data?.custom ?? [])
            .filter((category) => category.direction === direction)
            .map((category) => (
              <option key={category.uuid} value={`c:${category.uuid}`}>
                {category.name}
              </option>
            ))}
        </Select>
        <Input type="date" label={t('finance.filters.from')} value={values.from} onChange={(event) => set('from', event.target.value)} />
        <Input type="date" label={t('finance.filters.to')} value={values.to} onChange={(event) => set('to', event.target.value)} />
      </ListToolbar>

      {!data ? <FinanceState query={query} skeleton="table" /> : null}

      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            filtered ? (
              <EmptyState icon={Search} title={t('finance.entries.noMatchesTitle')} description={t('practice.noMatches')} />
            ) : (
              <EmptyState
                icon={Wallet}
                title={t(direction === 'expense' ? 'finance.entries.emptyExpenses' : 'finance.entries.emptyIncome')}
                description={t(direction === 'expense' ? 'finance.entries.emptyExpensesHint' : 'finance.entries.emptyIncomeHint')}
                action={
                  manage ? (
                    <ButtonLink to={paths.advocate.newEntry(direction)} icon={direction === 'expense' ? ArrowUpCircle : ArrowDownCircle}>
                      {t(direction === 'expense' ? 'finance.entries.addExpense' : 'finance.entries.addIncome')}
                    </ButtonLink>
                  ) : undefined
                }
              />
            )
          ) : (
            <>
              <p className="flex flex-wrap justify-between gap-2 border-b border-border bg-surface-muted px-5 py-3 text-sm text-muted-strong">
                <span>{t('finance.entries.count', { count: data.pagination.total })}</span>
                <span className="font-semibold text-foreground tabular-nums" data-testid="entries-total">
                  {t('finance.entries.total', { amount: formatMoney(data.total_minor, currency, language) })}
                </span>
              </p>
              <ul className="divide-y divide-border" aria-label={t('finance.entries.title')}>
                {data.items.map((entry) => (
                  <li key={entry.uuid}>
                    <Link
                      to={paths.advocate.editEntry(entry.uuid)}
                      className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-surface-muted focus-visible:bg-primary-soft focus-visible:outline-none"
                    >
                      <span className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                        <span className="block truncate font-medium text-foreground">{entry.description}</span>
                        <span className="block truncate text-xs text-muted">
                          {[categoryLabel(entry, t), entry.party, entry.case?.title].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                      {entry.files.length > 0 ? (
                        <span className="inline-flex items-center gap-1 text-xs text-muted">
                          <Paperclip size={14} aria-hidden />
                          {t('finance.entries.bills', { count: entry.files.length })}
                        </span>
                      ) : null}
                      <span className="text-sm text-muted">{formatDate(entry.entry_date, language)}</span>
                      <span className="text-sm font-semibold text-foreground tabular-nums">{formatMoney(entry.amount_minor, entry.currency, language)}</span>
                      <ChevronRight size={18} className="hidden text-muted sm:block" aria-hidden />
                    </Link>
                  </li>
                ))}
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
