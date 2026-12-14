import { ChevronDown, LifeBuoy, LogOut, Monitor, Moon, Settings, Sun, type LucideIcon } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { LanguageSwitcher } from '@/components/LanguageSwitcher'
import { Avatar, SegmentedControl } from '@/components/ui'
import type { AuthUser } from '@/features/auth/types'
import { useAppearance } from '@/features/preferences/appearance'
import { cn } from '@/lib/cn'
import { FONT_SIZES, type FontSize } from '@/lib/fontSize'
import { THEMES, type ThemePreference } from '@/lib/theme'

interface UserMenuProps {
  user: AuthUser
  settingsTo?: string
  /** Phase 15: help and support page (advocates and clients). */
  helpTo?: string
  onSignOut?: () => void
  /** Phase 16: extra entries (the admin console for advocates with admin access; leaving the console). */
  extras?: UserMenuExtra[]
  /** Phase 18 (D1): the Super Admin console is English-only (no language choice there). */
  hideLanguage?: boolean
}

export interface UserMenuExtra {
  label: string
  icon: LucideIcon
  to?: string
  onSelect?: () => void
  testId?: string
}

const themeIcons = { system: Monitor, light: Sun, dark: Moon } as const

/**
 * Header account menu: who is signed in; Phase 15: theme, text size and language (saved to the account,
 * D1/D2); account settings, help, sign out.
 */
export function UserMenu({ user, settingsTo, helpTo, onSignOut, extras = [], hideLanguage = false }: UserMenuProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const menuId = useId()
  const sizeId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const appearance = useAppearance()

  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    const onClick = (event: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('mousedown', onClick)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('mousedown', onClick)
    }
  }, [open])

  const itemClass = 'flex h-10 w-full items-center gap-3 rounded-control px-3 text-sm font-medium text-foreground hover:bg-surface-muted'

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={t('nav.userMenu')}
        onClick={() => setOpen((value) => !value)}
        className="flex items-center gap-1 rounded-pill p-0.5 hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
      >
        <Avatar name={user.name} size="md" />
        {/* Phones: the avatar alone is the button, leaving the header room for the practice switcher at large text sizes. */}
        <ChevronDown size={16} aria-hidden className={cn('hidden text-muted transition-transform sm:block', open && 'rotate-180')} />
      </button>
      {open ? (
        <div
          id={menuId}
          className="absolute right-0 top-full z-40 mt-2 max-h-[calc(100dvh-5rem)] w-72 animate-pop-in overflow-y-auto rounded-card border border-border bg-surface p-2 shadow-raised"
        >
          <div className="border-b border-border px-3 pt-1 pb-3">
            <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email ?? user.phone}</p>
          </div>
          <div className="flex flex-col gap-3 border-b border-border px-2 py-3" data-testid="appearance-menu">
            <div className="flex flex-col gap-1.5">
              <p className="px-1 text-xs font-semibold text-muted-strong">{t('appearance.theme')}</p>
              <SegmentedControl<ThemePreference>
                label={t('appearance.theme')}
                value={appearance.theme}
                onChange={appearance.setTheme}
                options={THEMES.map((value) => ({ value, label: t(`appearance.themes.${value}`), icon: themeIcons[value] }))}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor={sizeId} className="px-1 text-xs font-semibold text-muted-strong">
                {t('fontSize.title')}
              </label>
              <select
                id={sizeId}
                value={appearance.fontSize}
                onChange={(event) => appearance.setFontSize(event.target.value as FontSize)}
                className="h-10 rounded-control border border-border bg-surface px-3 text-sm text-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
              >
                {FONT_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {t(`fontSize.sizes.${size}`)}
                  </option>
                ))}
              </select>
            </div>
            {hideLanguage ? null : <LanguageSwitcher className="w-full [&_select]:w-full" />}
          </div>
          <ul className="flex flex-col gap-1 pt-2">
            {settingsTo ? (
              <li>
                <Link to={settingsTo} onClick={() => setOpen(false)} className={itemClass}>
                  <Settings size={18} aria-hidden className="text-muted" />
                  {t('nav.accountSettings')}
                </Link>
              </li>
            ) : null}
            {helpTo ? (
              <li>
                <Link to={helpTo} onClick={() => setOpen(false)} className={itemClass}>
                  <LifeBuoy size={18} aria-hidden className="text-muted" />
                  {t('help.title')}
                </Link>
              </li>
            ) : null}
            {extras.map((extra) => {
              const Icon = extra.icon
              return (
                <li key={extra.label}>
                  {extra.to ? (
                    <Link to={extra.to} onClick={() => setOpen(false)} className={itemClass} data-testid={extra.testId}>
                      <Icon size={18} aria-hidden className="text-muted" />
                      {extra.label}
                    </Link>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false)
                        extra.onSelect?.()
                      }}
                      className={itemClass}
                      data-testid={extra.testId}
                    >
                      <Icon size={18} aria-hidden className="text-muted" />
                      {extra.label}
                    </button>
                  )}
                </li>
              )
            })}
            {onSignOut ? (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    onSignOut()
                  }}
                  className={cn(itemClass, 'text-danger-strong')}
                >
                  <LogOut size={18} aria-hidden />
                  {t('nav.signOut')}
                </button>
              </li>
            ) : null}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
