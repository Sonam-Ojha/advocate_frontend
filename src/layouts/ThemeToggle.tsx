import { Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useAppearance } from '@/features/preferences/appearance'

/** Header button: switches between light and dark (saved to the account). Shows the mode it switches to. */
export function ThemeToggle() {
  const { t } = useTranslation()
  const appearance = useAppearance()
  const dark = appearance.resolvedTheme === 'dark'
  const Icon = dark ? Sun : Moon
  const label = t(dark ? 'appearance.toLight' : 'appearance.toDark')

  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={() => appearance.setTheme(dark ? 'light' : 'dark')}
      className="flex size-10 shrink-0 items-center justify-center rounded-pill text-muted-strong hover:bg-surface-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
    >
      <Icon size={20} aria-hidden />
    </button>
  )
}
