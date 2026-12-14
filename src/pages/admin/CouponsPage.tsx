import { Plus, Search, TicketPercent } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ButtonLink, Card, EmptyState, FilterBar, PageHeader, Pagination, QueryStates, SearchField, Select, StatCard, Table, type TableColumn } from '@/components/ui'
import { useMoney } from '@/features/admin/payments/format'
import { useAdminAccess } from '@/features/admin/access'
import { CouponStateBadge } from '@/features/admin/coupons/components'
import { useCouponValue } from '@/features/admin/coupons/format'
import { useCoupons, useCouponTotals } from '@/features/admin/coupons/queries'
import { COUPON_FILTERS, type AdminCoupon } from '@/features/admin/coupons/types'
import { formatDay } from '@/features/billing/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/**
 * Super Admin: coupons (Phase 17 D10) — code, discount, status, usage against the limit, discount given and validity.
 * Coupons are never deleted (deactivate instead). `coupons.view` / `coupons.edit`.
 */
export function CouponsPage() {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const money = useMoney()
  const value = useCouponValue()
  const language = i18n.resolvedLanguage
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const q = useDebouncedValue(search.trim())
  const query = useCoupons({ search: q, status, page })
  const totals = useCouponTotals()
  const filtered = Boolean(q || status)
  const title = t('adminPayments.coupons.title')
  const confirmed = (totals.data?.redemptions ?? []).filter((row) => row.status === 'confirmed')

  const columns: TableColumn<AdminCoupon>[] = [
    {
      key: 'code',
      header: t('adminPayments.coupons.code'),
      cell: (row) => (
        <div className="min-w-32">
          <Link to={paths.admin.coupon(row.uuid)} className="font-mono text-sm font-semibold text-primary hover:underline">
            {row.code}
          </Link>
          <p className="text-xs break-words text-muted">{row.name}</p>
        </div>
      ),
    },
    { key: 'value', header: t('adminPayments.coupons.discount'), cell: (row) => <span className="text-sm whitespace-nowrap">{value(row)}</span> },
    { key: 'status', header: t('adminPayments.table.status'), cell: (row) => <CouponStateBadge coupon={row} /> },
    {
      key: 'usage',
      header: t('adminPayments.coupons.usage'),
      cell: (row) => (
        <div className="text-sm whitespace-nowrap tabular-nums">
          <p className="text-foreground">
            {row.max_redemptions !== null
              ? t('adminPayments.coupons.usedOf', { used: row.usage.confirmed, limit: row.max_redemptions })
              : t('adminPayments.coupons.usedNoLimit', { used: row.usage.confirmed })}
          </p>
          {row.usage.reserved > 0 ? <p className="text-xs text-muted">{t('adminPayments.coupons.reserved', { count: row.usage.reserved })}</p> : null}
        </div>
      ),
    },
    {
      key: 'total',
      header: t('adminPayments.coupons.discountTotal'),
      align: 'right',
      hideBelow: 'md',
      cell: (row) => <span className="text-sm whitespace-nowrap tabular-nums">{money(row.usage.discount_total_minor, row.currency ?? undefined)}</span>,
    },
    {
      key: 'validity',
      header: t('adminPayments.coupons.validity'),
      hideBelow: 'lg',
      cell: (row) => (
        <span className="text-sm whitespace-nowrap text-muted-strong">
          {row.starts_at || row.ends_at
            ? t('adminPayments.coupons.validRange', { from: formatDay(row.starts_at, language) || '—', to: formatDay(row.ends_at, language) || t('adminPayments.coupons.noEnd') })
            : t('adminPayments.coupons.always')}
        </span>
      ),
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="admin-coupons">
      <PageHeader
        title={title}
        description={t('adminPayments.coupons.description')}
        actions={
          can('coupons.edit') ? (
            <ButtonLink to={paths.admin.newCoupon} icon={Plus} data-testid="new-coupon">
              {t('adminPayments.coupons.new')}
            </ButtonLink>
          ) : null
        }
      />
      {totals.data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3" data-testid="coupon-totals">
          <StatCard icon={TicketPercent} label={t('adminPayments.coupons.totalCoupons')} value={String(totals.data.coupons.total)} footer={t('adminPayments.coupons.activeCount', { count: totals.data.coupons.active })} />
          <StatCard icon={TicketPercent} tone="success" label={t('adminPayments.coupons.totalUses')} value={String(confirmed.reduce((sum, row) => sum + row.uses, 0))} />
          <StatCard
            icon={TicketPercent}
            tone="accent"
            label={t('adminPayments.coupons.totalDiscount')}
            value={confirmed.length === 0 ? money(0) : confirmed.map((row) => money(row.discount_minor, row.currency)).join(' · ')}
          />
        </div>
      ) : null}
      <FilterBar label={t('adminPayments.filters')}>
        <SearchField
          label={t('adminPayments.search')}
          showLabel
          value={search}
          placeholder={t('adminPayments.coupons.searchPlaceholder')}
          onChange={(text) => {
            setSearch(text)
            setPage(1)
          }}
          className="sm:col-span-2 lg:w-72"
        />
        <Select
          label={t('adminPayments.table.status')}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value)
            setPage(1)
          }}
        >
          <option value="">{t('adminPayments.any')}</option>
          {COUPON_FILTERS.map((item) => (
            <option key={item} value={item}>
              {t(`adminPayments.coupons.states.${item}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <Card>
          <EmptyState
            icon={filtered ? Search : TicketPercent}
            title={t(filtered ? 'adminPayments.noMatchTitle' : 'adminPayments.coupons.emptyTitle')}
            description={t(filtered ? 'adminPayments.noMatch' : 'adminPayments.coupons.empty')}
          />
        </Card>
      ) : (
        <Table<AdminCoupon>
          caption={title}
          columns={columns}
          rows={query.data.items}
          rowKey={(row) => row.uuid}
          footer={
            <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
          }
        />
      )}
    </div>
  )
}
