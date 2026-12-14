import { useQueryClient } from '@tanstack/react-query'
import { Building2, X } from 'lucide-react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Alert, IconButton } from '@/components/ui'
import { onPracticeUnavailable, setSelectedPractice } from '@/lib/api/practice'
import { paths } from '@/routes/paths'
import { useCurrentPractice, useResetPracticeData, useSelectedPracticeUuid, useSwitchPractice } from './practice'
import { practiceListKey } from './queries'

/**
 * Header control for advocates who belong to several practices (their
 * independent practice and chambers). Compact on phones: the name is
 * truncated and the label is for screen readers only.
 */
export function PracticeSwitcher() {
  const { t } = useTranslation()
  const id = useId()
  const { practice, practices } = useCurrentPractice()
  const switchTo = useSwitchPractice()
  if (practices.length < 2 || !practice) return null

  return (
    <div className="relative flex min-w-0 items-center">
      <label htmlFor={id} className="sr-only">
        {t('chambers.switcher.label')}
      </label>
      <Building2 size={16} className="pointer-events-none absolute left-3 hidden text-muted sm:block" aria-hidden />
      <select
        id={id}
        data-testid="practice-switcher"
        value={practice.uuid}
        title={practice.name}
        onChange={(event) => {
          if (event.target.value !== practice.uuid) switchTo(event.target.value)
        }}
        className="h-10 w-full max-w-36 min-w-0 truncate rounded-control border border-border bg-surface pr-7 pl-3 text-sm sm:pr-8 sm:pl-9 font-medium text-foreground shadow-card hover:bg-surface-muted focus:border-primary focus:ring-2 focus:ring-primary/20 focus:outline-none sm:max-w-64"
      >
        {practices.map((item) => (
          <option key={item.uuid} value={item.uuid}>
            {item.type === 'individual_practice' ? t('chambers.switcher.independent', { name: item.name }) : item.name}
          </option>
        ))}
      </select>
    </div>
  )
}

/**
 * Keeps the selected practice valid. When the server says it is no longer
 * available (403 `practice_unavailable`: removed, left or suspended), or the
 * practice list no longer contains it, the selection is cleared, the
 * practice list and data reload and the dashboard opens with a notice.
 */
export function PracticeSync() {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const reset = useResetPracticeData()
  const selected = useSelectedPracticeUuid()
  const { practices, isPending } = useCurrentPractice()
  const [notice, setNotice] = useState(false)

  useEffect(
    () =>
      onPracticeUnavailable(() => {
        setNotice(true)
        void queryClient.invalidateQueries({ queryKey: practiceListKey })
        reset()
        void navigate(paths.advocate.root)
      }),
    [queryClient, reset, navigate],
  )

  // A stored practice the user no longer belongs to (e.g. after leaving it in another tab).
  const stale = !isPending && practices.length > 0 && selected !== null && !practices.some((p) => p.uuid === selected)
  useEffect(() => {
    if (!stale) return
    setSelectedPractice(null)
    reset()
  }, [stale, reset])

  if (!notice) return null
  return (
    <div className="mb-6 flex items-start gap-2" data-testid="practice-unavailable">
      <Alert tone="warning" role="status" className="flex-1">
        {t('chambers.switcher.unavailable')}
      </Alert>
      <IconButton icon={X} label={t('chambers.switcher.dismiss')} onClick={() => setNotice(false)} />
    </div>
  )
}
