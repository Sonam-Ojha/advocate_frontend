import type { PaymentPerson, PaymentStatus } from '@/features/admin/payments/types'

/**
 * Phase 17 D10 coupon contracts (docs/PAYMENT_ARCHITECTURE.md §5; web only). A percent coupon's `value` is 1–100; a fixed
 * coupon's `value` is minor units (paise) in `currency`. Coupons are never deleted (deactivate instead) and the code never
 * changes. `plans` are plan codes (empty = every plan).
 */
export const COUPON_TYPES = ['percent', 'fixed'] as const
export type CouponType = (typeof COUPON_TYPES)[number]

export const PURCHASE_TYPES = ['any', 'first_purchase', 'renewal'] as const
export type PurchaseType = (typeof PURCHASE_TYPES)[number]

export const COUPON_FILTERS = ['active', 'inactive', 'expired'] as const

export const REDEMPTION_STATUSES = ['reserved', 'confirmed', 'released'] as const
export type RedemptionStatus = (typeof REDEMPTION_STATUSES)[number]

export interface AdminCoupon {
  uuid: string
  code: string
  name: string
  type: CouponType
  value: number
  currency: string | null
  plans: (string | null)[]
  user: PaymentPerson | null
  purchase_type: PurchaseType
  min_amount_minor: number | null
  max_discount_minor: number | null
  starts_at: string | null
  ends_at: string | null
  max_redemptions: number | null
  max_per_user: number | null
  is_active: boolean
  usage: { confirmed: number; reserved: number; discount_total_minor: number }
  created_at: string | null
  updated_at: string | null
}

export interface CouponRedemption {
  uuid: string
  status: RedemptionStatus
  discount_minor: number
  currency: string
  customer: PaymentPerson | null
  payment: { uuid: string; status: PaymentStatus; amount_minor: number } | null
  reserved_at: string | null
  confirmed_at: string | null
  released_at: string | null
  release_reason: string | null
}

export interface CouponTotals {
  coupons: { total: number; active: number }
  redemptions: { status: RedemptionStatus; currency: string; uses: number; discount_minor: number }[]
}

/** `POST /admin/coupons` / `PATCH /admin/coupons/{uuid}` body (the code only when creating). */
export interface CouponPayload {
  code?: string
  name: string
  type: CouponType
  value: number
  plans?: string[]
  user?: string | null
  purchase_type: PurchaseType
  min_amount_minor: number | null
  max_discount_minor: number | null
  starts_at?: string | null
  ends_at?: string | null
  max_redemptions: number | null
  max_per_user: number | null
  is_active?: boolean
}
