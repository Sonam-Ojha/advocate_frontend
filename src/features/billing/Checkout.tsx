import { CreditCard, Tag, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Alert, Badge, Button, Dialog, Input, useToast } from '@/components/ui'
import { ApiError } from '@/lib/api/client'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'
import { formatDay, formatMoney, newRequestId, refusalText } from './format'
import { useCheckout, useFreePlan, useQuote, useSchedulePlanChange } from './queries'
import type { PlanChangePreview, PriceQuote } from './types'

interface PlanDialogProps {
  preview: PlanChangePreview
  onClose: () => void
}

/**
 * What choosing a plan does, decided by the server's preview (Phase 17):
 * - a refusal is explained and nothing else is offered;
 * - a downgrade is scheduled for the period end after a confirmation (nothing is charged);
 * - a free plan is activated without a payment;
 * - a new plan, renewal or upgrade goes to checkout with the full price breakdown and an optional coupon.
 */
export function PlanDialog({ preview, onClose }: PlanDialogProps) {
  const { t } = useTranslation()
  const name = preview.plan.name
  const title = preview.refusal
    ? name
    : preview.kind === 'downgrade'
      ? t('billing.change.downgradeTitle', { plan: name })
      : preview.is_free
        ? t('billing.change.freeTitle', { plan: name })
        : t(`billing.change.title.${preview.kind}`, { plan: name })

  return (
    <Dialog open title={title} closeLabel={t('ui.close')} onClose={onClose} size="md">
      {preview.refusal ? (
        <RefusalBody code={preview.refusal} onClose={onClose} />
      ) : preview.kind === 'downgrade' ? (
        <DowngradeBody preview={preview} onClose={onClose} />
      ) : preview.is_free ? (
        <FreePlanBody preview={preview} onClose={onClose} />
      ) : (
        <CheckoutBody preview={preview} onClose={onClose} />
      )}
    </Dialog>
  )
}

function RefusalBody({ code, onClose }: { code: string; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  return (
    <div className="flex flex-col gap-4">
      <Alert tone="warning" role="alert">
        {refusalText(code, t, i18n.exists)}
      </Alert>
      <Button variant="secondary" onClick={onClose} className="self-end">
        {t('ui.close')}
      </Button>
    </div>
  )
}

function DowngradeBody({ preview, onClose }: PlanDialogProps) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const schedule = useSchedulePlanChange()
  const date = formatDay(preview.effective_at, i18n.resolvedLanguage)
  const error = requestError(schedule.error, t)
  return (
    <div className="flex flex-col gap-4" data-testid="downgrade-confirm">
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-foreground">
        <li>{t('billing.change.downgradeKeep', { date })}</li>
        <li>{t('billing.change.downgradeStart', { plan: preview.plan.name, date })}</li>
        <li>{t('billing.change.downgradeNoCharge')}</li>
        <li>{t('billing.change.downgradeUndo')}</li>
      </ul>
      {error ? (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      ) : null}
      <DialogButtons
        onClose={onClose}
        confirmLabel={t('billing.change.downgradeConfirm', { date })}
        loading={schedule.isPending}
        onConfirm={() =>
          schedule.mutate(preview.plan.uuid, {
            onSuccess: () => {
              toast.show({ title: t('billing.change.downgradeDone', { plan: preview.plan.name, date }), tone: 'success' })
              onClose()
            },
          })
        }
      />
    </div>
  )
}

function FreePlanBody({ preview, onClose }: PlanDialogProps) {
  const { t } = useTranslation()
  const toast = useToast()
  const free = useFreePlan()
  const error = requestError(free.error, t)
  return (
    <div className="flex flex-col gap-4" data-testid="free-plan-confirm">
      <p className="text-sm text-foreground">{t('billing.change.freeBody', { plan: preview.plan.name })}</p>
      {error ? (
        <Alert tone="danger" role="alert">
          {error}
        </Alert>
      ) : null}
      <DialogButtons
        onClose={onClose}
        confirmLabel={t('billing.change.freeConfirm')}
        loading={free.isPending}
        onConfirm={() =>
          free.mutate(preview.plan.uuid, {
            onSuccess: () => {
              toast.show({ title: t('billing.change.freeDone', { plan: preview.plan.name }), tone: 'success' })
              onClose()
            },
          })
        }
      />
    </div>
  )
}

/**
 * Checkout: the server's breakdown, an optional coupon (checked by the server), then the payment. One request_id per
 * attempt: kept when the same attempt is sent again after an error, new when the coupon changes (another attempt).
 */
function CheckoutBody({ preview, onClose }: PlanDialogProps) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const quote = useQuote()
  const checkout = useCheckout()
  const [code, setCode] = useState('')
  const [applied, setApplied] = useState<{ code: string; quote: PriceQuote } | null>(null)
  const [requestId, setRequestId] = useState(newRequestId)
  const breakdown = applied?.quote ?? preview.quote
  const plan = preview.plan.uuid
  const couponError = quote.error ? (requestError(quote.error, t) ?? t('billing.coupon.invalid')) : null
  const payError = requestError(checkout.error, t)

  const apply = (event: FormEvent) => {
    event.preventDefault()
    const value = code.trim()
    if (!value) return
    quote.mutate(
      { plan, coupon: value },
      {
        onSuccess: (data) => {
          setApplied({ code: data.coupon?.code ?? value.toUpperCase(), quote: data.quote })
          setRequestId(newRequestId())
          checkout.reset()
        },
      },
    )
  }

  const remove = () => {
    setApplied(null)
    setCode('')
    quote.reset()
    setRequestId(newRequestId())
    checkout.reset()
  }

  const pay = () =>
    checkout.mutate(
      { plan, request_id: requestId, coupon: applied?.code ?? null },
      {
        onSuccess: (result) => void navigate(paths.advocate.subscriptionPayment(result.payment.uuid)),
        onError: (error) => {
          // The server refuses a key it already used for another plan or coupon: that attempt is over.
          if (error instanceof ApiError && error.code === 'request_id_reused') setRequestId(newRequestId())
        },
      },
    )

  return (
    <div className="flex flex-col gap-5" data-testid="checkout-dialog" data-request-id={requestId}>
      <p className="text-sm text-foreground">{t(`billing.change.explain.${preview.kind}`)}</p>
      <QuoteBreakdown quote={breakdown} coupon={applied?.code ?? null} />

      {applied ? (
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="success">
            <Tag size={14} aria-hidden className="mr-1 inline" />
            {t('billing.coupon.applied', { code: applied.code })}
          </Badge>
          <Button size="sm" variant="ghost" icon={X} onClick={remove}>
            {t('billing.coupon.remove')}
          </Button>
        </div>
      ) : (
        <form onSubmit={apply} className="flex flex-wrap items-end gap-2" noValidate>
          <Input
            label={t('billing.coupon.label')}
            hint={t('billing.coupon.hint')}
            value={code}
            maxLength={40}
            autoComplete="off"
            onChange={(event) => setCode(event.target.value)}
            error={couponError ?? undefined}
            className="min-w-0 basis-full sm:flex-1 sm:basis-0"
          />
          <Button type="submit" variant="secondary" loading={quote.isPending} disabled={code.trim() === ''}>
            {t('billing.coupon.apply')}
          </Button>
        </form>
      )}

      {payError ? (
        <Alert tone="danger" role="alert">
          {payError} {t('billing.checkout.retryNote')}
        </Alert>
      ) : null}
      <p className="text-xs text-muted">{t('billing.checkout.noHidden')}</p>
      <DialogButtons
        onClose={onClose}
        confirmLabel={payError ? t('billing.checkout.retry') : t('billing.checkout.pay', { amount: formatMoney(breakdown.payable_minor, breakdown.currency, i18n.resolvedLanguage) })}
        icon={CreditCard}
        loading={checkout.isPending}
        onConfirm={pay}
      />
    </div>
  )
}

/** Base, discounts, credit, tax and the payable total, all from the server (nothing is calculated here). */
export function QuoteBreakdown({ quote, coupon }: { quote: PriceQuote; coupon: string | null }) {
  const { t, i18n } = useTranslation()
  const money = (minor: number) => formatMoney(minor, quote.currency, i18n.resolvedLanguage)
  const rows: [string, string, string][] = [
    ['base', t('billing.quote.base'), money(quote.base_minor)],
    ...(quote.discount_minor > 0 ? [['discount', t('billing.quote.discount'), `− ${money(quote.discount_minor)}`] as [string, string, string]] : []),
    ...(quote.extra_discount_minor > 0 ? [['coupon', coupon ? t('billing.quote.couponCode', { code: coupon }) : t('billing.quote.coupon'), `− ${money(quote.extra_discount_minor)}`] as [string, string, string]] : []),
    ...(quote.credit_minor > 0 ? [['credit', t('billing.quote.credit'), `− ${money(quote.credit_minor)}`] as [string, string, string]] : []),
    ['tax', t('billing.quote.tax'), money(quote.tax_minor)],
  ]
  return (
    <dl className="flex flex-col gap-2 rounded-control border border-border p-4 text-sm" data-testid="quote-breakdown">
      {rows.map(([key, label, value]) => (
        <div key={key} className="flex justify-between gap-4" data-row={key}>
          <dt className="min-w-0 text-muted">{label}</dt>
          <dd className="shrink-0 text-foreground">{value}</dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 border-t border-border pt-2 text-base font-semibold text-foreground" data-row="payable">
        <dt>{t('billing.quote.payable')}</dt>
        <dd data-testid="quote-payable">{money(quote.payable_minor)}</dd>
      </div>
    </dl>
  )
}

function DialogButtons({ onClose, onConfirm, confirmLabel, loading, icon }: { onClose: () => void; onConfirm: () => void; confirmLabel: string; loading: boolean; icon?: typeof CreditCard }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
      <Button variant="secondary" onClick={onClose}>
        {t('ui.cancel')}
      </Button>
      <Button icon={icon} loading={loading} onClick={onConfirm}>
        {confirmLabel}
      </Button>
    </div>
  )
}
