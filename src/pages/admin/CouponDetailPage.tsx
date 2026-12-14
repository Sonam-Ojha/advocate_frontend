import { Pencil, Power, PowerOff, Receipt } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Badge, Button, ButtonLink, Card, CardBody, CardHeader, ConfirmDialog, EmptyState, FilterBar, PageHeader, Pagination, QueryStates, Select, Table, useToast, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { CouponStateBadge } from '@/features/admin/coupons/components'
import { useCouponValue } from '@/features/admin/coupons/format'
import { useCoupon, useCouponRedemptions, useCouponStatus } from '@/features/admin/coupons/queries'
import { REDEMPTION_STATUSES, type AdminCoupon, type CouponRedemption } from '@/features/admin/coupons/types'
import { PaymentStatusBadge, ShortId } from '@/features/admin/payments/components'
import { useMoney, usePaymentLabel, useWhen } from '@/features/admin/payments/format'
import { Facts } from '@/features/admin/people/components'
import { formError } from '@/features/auth/formErrors'
import { formatDay } from '@/features/billing/format'
import { paths } from '@/routes/paths'

/**
 * Super Admin: one coupon (Phase 17 D10) — its rules, usage and discount given, activate / deactivate and the redemption
 * history (reserved at checkout, confirmed when paid, released on failure or cancellation). `coupons.view` / `coupons.edit`.
 */
export function CouponDetailPage() {
  const { uuid = '' } = useParams()
  const query = useCoupon(uuid)
  if (!query.data) {
    return <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.coupons} />
  }
  return <CouponView coupon={query.data} />
}

function CouponView({ coupon }: { coupon: AdminCoupon }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const money = useMoney()
  const value = useCouponValue()
  const when = useWhen()
  const language = i18n.resolvedLanguage
  const [confirming, setConfirming] = useState(false)
  const status = useCouponStatus(coupon.uuid)
  const currency = coupon.currency ?? undefined
  const toggle = () =>
    status.mutate(!coupon.is_active, {
      onSuccess: () => {
        toast.show({ title: t(coupon.is_active ? 'adminPayments.coupons.deactivated' : 'adminPayments.coupons.activated'), tone: 'success' })
        setConfirming(false)
      },
      onError: (error) => toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError'), tone: 'danger' }),
    })

  const facts: [string, ReactNode][] = [
    [t('adminPayments.coupons.discount'), value(coupon)],
    [t('adminPayments.coupons.purchaseType'), t(`adminPayments.coupons.purchaseTypes.${coupon.purchase_type}`)],
    [t('adminPayments.coupons.plans'), coupon.plans.length === 0 ? t('adminPayments.coupons.allPlans') : coupon.plans.map((code) => code ?? '—').join(', ')],
    [t('adminPayments.coupons.user'), coupon.user ? [coupon.user.name, coupon.user.email].filter(Boolean).join(' · ') : t('adminPayments.coupons.anyAdvocate')],
    [t('adminPayments.coupons.minAmount'), coupon.min_amount_minor !== null ? money(coupon.min_amount_minor, currency) : ''],
    [t('adminPayments.coupons.maxDiscount'), coupon.max_discount_minor !== null ? money(coupon.max_discount_minor, currency) : ''],
    [t('adminPayments.coupons.maxRedemptions'), coupon.max_redemptions ?? t('adminPayments.coupons.noLimit')],
    [t('adminPayments.coupons.maxPerUser'), coupon.max_per_user ?? t('adminPayments.coupons.noLimit')],
    [t('adminPayments.coupons.startsOn'), formatDay(coupon.starts_at, language) || t('adminPayments.coupons.immediately')],
    [t('adminPayments.coupons.endsOn'), formatDay(coupon.ends_at, language) || t('adminPayments.coupons.noEnd')],
    [t('adminPayments.coupons.created'), when(coupon.created_at)],
  ]
  const usage: [string, ReactNode][] = [
    [t('adminPayments.coupons.confirmedUses'), String(coupon.usage.confirmed)],
    [t('adminPayments.coupons.reservedUses'), String(coupon.usage.reserved)],
    [t('adminPayments.coupons.remaining'), coupon.max_redemptions !== null ? String(Math.max(0, coupon.max_redemptions - coupon.usage.confirmed - coupon.usage.reserved)) : t('adminPayments.coupons.noLimit')],
    [t('adminPayments.coupons.discountTotal'), money(coupon.usage.discount_total_minor, currency)],
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="coupon-detail">
      <PageHeader
        title={coupon.code}
        description={coupon.name}
        breadcrumbs={[{ label: t('adminPayments.coupons.title'), to: paths.admin.coupons }]}
        meta={<CouponStateBadge coupon={coupon} />}
        actions={
          can('coupons.edit') ? (
            <div className="flex flex-wrap gap-2" data-testid="coupon-actions">
              <ButtonLink to={paths.admin.editCoupon(coupon.uuid)} variant="secondary" icon={Pencil}>
                {t('adminPayments.coupons.edit')}
              </ButtonLink>
              {coupon.is_active ? (
                <Button variant="danger" icon={PowerOff} onClick={() => setConfirming(true)}>
                  {t('adminPayments.coupons.deactivate')}
                </Button>
              ) : (
                <Button icon={Power} loading={status.isPending} onClick={toggle}>
                  {t('adminPayments.coupons.activate')}
                </Button>
              )}
            </div>
          ) : null
        }
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card role="region" aria-labelledby="coupon-rules-heading">
          <CardHeader id="coupon-rules-heading" title={t('adminPayments.coupons.rules')} />
          <CardBody>
            <Facts items={facts} testId="coupon-facts" />
          </CardBody>
        </Card>
        <Card role="region" aria-labelledby="coupon-usage-heading">
          <CardHeader id="coupon-usage-heading" title={t('adminPayments.coupons.usage')} description={t('adminPayments.coupons.usageHelp')} />
          <CardBody>
            <Facts items={usage} testId="coupon-usage" />
          </CardBody>
        </Card>
      </div>
      <Redemptions coupon={coupon} />
      <ConfirmDialog
        open={confirming}
        title={t('adminPayments.coupons.deactivateTitle', { code: coupon.code })}
        description={t('adminPayments.coupons.deactivateHelp')}
        confirmLabel={t('adminPayments.coupons.deactivate')}
        cancelLabel={t('ui.cancel')}
        tone="danger"
        loading={status.isPending}
        onConfirm={toggle}
        onCancel={() => setConfirming(false)}
      />
    </div>
  )
}

function Redemptions({ coupon }: { coupon: AdminCoupon }) {
  const { t } = useTranslation()
  const label = usePaymentLabel()
  const money = useMoney()
  const when = useWhen()
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(1)
  const query = useCouponRedemptions(coupon.uuid, { status, page })
  const caption = t('adminPayments.coupons.redemptions')
  const columns: TableColumn<CouponRedemption>[] = [
    {
      key: 'customer',
      header: t('adminPayments.table.customer'),
      cell: (row) => (
        <div className="min-w-36">
          <p className="font-medium break-words text-foreground">{row.customer?.name ?? t('adminPayments.accountGone')}</p>
          <p className="text-xs break-words text-muted">{row.customer?.email ?? ''}</p>
        </div>
      ),
    },
    { key: 'status', header: t('adminPayments.table.status'), cell: (row) => <Badge tone={row.status === 'confirmed' ? 'success' : row.status === 'reserved' ? 'warning' : 'neutral'}>{label('redemptionStatuses', row.status)}</Badge> },
    { key: 'discount', header: t('adminPayments.coupons.discount'), align: 'right', cell: (row) => <span className="text-sm whitespace-nowrap tabular-nums">{money(row.discount_minor, row.currency)}</span> },
    {
      key: 'payment',
      header: t('adminPayments.coupons.payment'),
      hideBelow: 'md',
      cell: (row) =>
        row.payment ? (
          <span className="inline-flex flex-wrap items-center gap-2">
            <Link to={paths.admin.payment(row.payment.uuid)} className="text-primary hover:underline">
              <ShortId uuid={row.payment.uuid} />
            </Link>
            <PaymentStatusBadge status={row.payment.status} />
          </span>
        ) : (
          '—'
        ),
    },
    {
      key: 'when',
      header: t('adminPayments.table.date'),
      hideBelow: 'lg',
      cell: (row) => (
        <div className="text-sm whitespace-nowrap text-muted-strong">
          <p>{when(row.confirmed_at ?? row.released_at ?? row.reserved_at)}</p>
          {row.release_reason ? <p className="text-xs text-muted">{label('releaseReasons', row.release_reason)}</p> : null}
        </div>
      ),
    },
  ]
  return (
    <Card role="region" aria-labelledby="coupon-redemptions-heading">
      <CardHeader id="coupon-redemptions-heading" title={caption} description={t('adminPayments.coupons.redemptionsHelp')} />
      <CardBody className="flex flex-col gap-4">
        <FilterBar label={t('adminPayments.filters')}>
          <Select
            label={t('adminPayments.table.status')}
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(1)
            }}
          >
            <option value="">{t('adminPayments.any')}</option>
            {REDEMPTION_STATUSES.map((value) => (
              <option key={value} value={value}>
                {label('redemptionStatuses', value)}
              </option>
            ))}
          </Select>
        </FilterBar>
        {!query.data ? (
          <QueryStates inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <EmptyState icon={Receipt} title={t('adminPayments.coupons.noRedemptions')} as="h3" className="py-6" />
        ) : (
          <Table<CouponRedemption>
            caption={caption}
            columns={columns}
            rows={query.data.items}
            rowKey={(row) => row.uuid}
            footer={
              <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
            }
          />
        )}
      </CardBody>
    </Card>
  )
}
