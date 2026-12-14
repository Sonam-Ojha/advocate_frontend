import { Languages } from 'lucide-react'
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { SUPPORTED_LOCALES } from '@/config/locales'
import { useChangeLanguage } from '@/features/account/useChangeLanguage'
import { cn } from '@/lib/cn'

export function LanguageSwitcher({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const change = useChangeLanguage()
  const id = useId()

  return (
    <div className={cn('relative flex items-center', className)}>
      <label htmlFor={id} className="sr-only">
        {t('language.label')}
      </label>
      <Languages size={16} className="pointer-events-none absolute left-3 text-muted" aria-hidden />
      <select
        id={id}
        value={i18n.resolvedLanguage}
        onChange={(event) => change(event.target.value)}
        className="h-10 rounded-control border border-border bg-surface pr-8 pl-9 text-sm text-foreground shadow-card hover:bg-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none"
      >
        {SUPPORTED_LOCALES.map((locale) => (
          <option key={locale.code} value={locale.code} lang={locale.code}>
            {locale.nativeName}
          </option>
        ))}
      </select>
    </div>
  )
}
