import type { LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { cn } from '@/lib/cn'
import { buttonClasses, type ButtonSize, type ButtonVariant } from './buttonClasses'
import { Spinner } from './Spinner'

interface CommonProps {
  variant?: ButtonVariant
  size?: ButtonSize
  /** Lucide icon shown before the label. */
  icon?: LucideIcon
  /** Lucide icon shown after the label. */
  iconRight?: LucideIcon
  block?: boolean
  children?: ReactNode
}

export interface ButtonProps extends CommonProps, ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean
}

export function Button({
  variant,
  size,
  icon: Icon,
  iconRight: IconRight,
  block,
  loading = false,
  disabled,
  className,
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(buttonClasses({ variant, size, block }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Spinner /> : Icon ? <Icon size={18} aria-hidden /> : null}
      {children}
      {IconRight ? <IconRight size={18} aria-hidden /> : null}
    </button>
  )
}

export type ButtonLinkProps = CommonProps & LinkProps

/** A router link styled as a button. */
export function ButtonLink({ variant, size, icon: Icon, iconRight: IconRight, block, className, children, ...props }: ButtonLinkProps) {
  return (
    <Link className={cn(buttonClasses({ variant, size, block }), className as string)} {...props}>
      {Icon ? <Icon size={18} aria-hidden /> : null}
      {children}
      {IconRight ? <IconRight size={18} aria-hidden /> : null}
    </Link>
  )
}
