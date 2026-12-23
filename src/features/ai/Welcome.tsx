import { MessageSquareText, Sparkles } from 'lucide-react'
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '@/features/auth/context'
import { cn } from '@/lib/cn'

/** The assistant's round avatar: small in the chat header, large in the greeting. */
export function AiAvatar({ size = 'sm' }: { size?: 'sm' | 'lg' }) {
  return (
    <span
      aria-hidden
      className={cn('inline-flex shrink-0 items-center justify-center rounded-pill bg-primary text-primary-foreground', size === 'lg' ? 'size-16' : 'size-9')}
    >
      <Sparkles size={size === 'lg' ? 28 : 18} />
    </span>
  )
}

const PREFIXES = new Set(['adv', 'adv.', 'advocate', 'dr', 'dr.', 'mr', 'mr.', 'mrs', 'mrs.', 'ms', 'ms.', 'shri', 'smt', 'smt.'])

/** "Adv. Asha Verma" → "Asha": the first word of a name after a title such as Adv., Dr. or Shri. */
function firstName(name: string | null | undefined): string | null {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean)
  const word = words.find((part) => !PREFIXES.has(part.toLowerCase()))
  return word ?? null
}

const SUGGESTIONS = ['s1', 's2', 's3'] as const

/**
 * The empty chat: the avatar, "Hi, Asha" and three suggested questions (a click puts the question in the
 * box, it never sends). `children` (a notice or the consent card) take the place of the suggestions.
 */
export function AiWelcome({ blocked = false, onPick, children }: { blocked?: boolean; onPick?: (question: string) => void; children?: ReactNode }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const name = firstName(user?.name)
  const showSuggestions = !blocked && !children && onPick !== undefined

  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-5">
      <AiAvatar size="lg" />
      <h3 className="text-center text-2xl font-semibold text-foreground">{name ? t('ai.welcome.greeting', { name }) : t('ai.welcome.greetingNoName')}</h3>
      {showSuggestions ? (
        <div role="group" aria-label={t('ai.suggestions.label')} className="flex w-full flex-col gap-2">
          {SUGGESTIONS.map((key) => {
            const question = t(`ai.suggestions.${key}`)
            return (
              <button
                key={key}
                type="button"
                onClick={() => onPick(question)}
                className="flex w-full items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 text-left text-sm font-medium text-foreground shadow-card transition-colors hover:bg-primary-soft"
              >
                <MessageSquareText size={18} aria-hidden className="shrink-0 text-primary" />
                <span className="min-w-0">{question}</span>
              </button>
            )
          })}
        </div>
      ) : null}
      {children}
    </div>
  )
}
