import { Ban, Link2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Button } from '@/components/ui'
import { formatDate } from '@/features/practice/format'
import type { AiLawStatus, AiLibraryAmendment, AiLibraryEntry, AiLibraryTextStatus } from './types'

/** Judgment text shown before "Show more" (a judgment can run to hundreds of pages). */
const BODY_PREVIEW = 3000

/** "Repealed" and "Text not imported" markers of a library entry (nothing for an in-force act with its text). */
export function LawBadges({ status, textStatus }: { status?: AiLawStatus | null; textStatus?: AiLibraryTextStatus }) {
  const { t } = useTranslation()
  return (
    <>
      {status === 'repealed' ? (
        <Badge tone="danger" icon={Ban} data-testid="law-repealed">
          {t('ai.law.repealed')}
        </Badge>
      ) : null}
      {textStatus === 'link_only' ? (
        <Badge tone="warning" icon={Link2} data-testid="law-link-only">
          {t('ai.law.linkOnly')}
        </Badge>
      ) : null}
    </>
  )
}

/** Amending acts recorded for an act: what changed, from when, with the official link. */
export function AmendmentsList({ amendments }: { amendments: AiLibraryAmendment[] }) {
  const { t, i18n } = useTranslation()
  if (amendments.length === 0) return null
  return (
    <div className="flex flex-col gap-2" data-testid="library-amendments">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t('ai.law.amendments')}</p>
      <ul className="flex flex-col gap-2">
        {amendments.map((amendment, index) => (
          <li key={`${amendment.title}-${index}`} className="flex flex-col gap-0.5 text-sm">
            <span className="font-medium break-words text-foreground">{amendment.title}</span>
            <span className="text-xs break-words text-muted">
              {[
                amendment.effective_on ? t('ai.law.effectiveFrom', { date: formatDate(amendment.effective_on, i18n.resolvedLanguage) }) : null,
                amendment.sections.length > 0 ? t('ai.law.amendedSections', { sections: amendment.sections.join(', ') }) : null,
                amendment.note,
              ]
                .filter(Boolean)
                .join(' · ')}
            </span>
            {amendment.source_url ? (
              <a href={amendment.source_url} target="_blank" rel="noopener noreferrer" className="self-start text-xs font-medium text-primary hover:underline">
                {t('ai.library.officialSource')}
              </a>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Sections of an act as plain text, marking the ones no longer in force. */
export function SectionsList({ sections }: { sections: AiLibraryEntry['sections'] }) {
  const { t, i18n } = useTranslation()
  if (sections.length === 0) return null
  return (
    <ul className="flex flex-col gap-3">
      {sections.map((section) => (
        <li key={section.number} className="flex flex-col gap-1">
          <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
            <span>
              {t('ai.library.section', { number: section.number })}
              {section.heading ? ` · ${section.heading}` : ''}
            </span>
            {section.status && section.status !== 'in_force' ? <Badge tone="warning">{t(`ai.law.sectionStatus.${section.status}`, { defaultValue: section.status })}</Badge> : null}
          </p>
          {section.effective_from || section.note ? (
            <p className="text-xs break-words text-muted">
              {[section.effective_from ? t('ai.law.effectiveFrom', { date: formatDate(section.effective_from, i18n.resolvedLanguage) }) : null, section.note].filter(Boolean).join(' · ')}
            </p>
          ) : null}
          <p className="whitespace-pre-wrap text-foreground">{section.text}</p>
        </li>
      ))}
    </ul>
  )
}

/** Judgment text as plain text: the beginning first, the rest on request. */
export function JudgmentBody({ body, truncated }: { body: string; truncated?: boolean }) {
  const { t } = useTranslation()
  const [all, setAll] = useState(false)
  const long = body.length > BODY_PREVIEW
  return (
    <div className="flex flex-col gap-2" data-testid="library-body">
      <p className="text-xs font-semibold tracking-wide text-muted uppercase">{t('ai.law.judgmentText')}</p>
      <p className="break-words whitespace-pre-wrap text-foreground">{long && !all ? `${body.slice(0, BODY_PREVIEW)}…` : body}</p>
      {long ? (
        <Button variant="ghost" size="sm" className="self-start" aria-expanded={all} onClick={() => setAll((value) => !value)}>
          {all ? t('ai.law.showLess') : t('ai.law.showMore')}
        </Button>
      ) : null}
      {truncated && (all || !long) ? <p className="text-xs text-muted">{t('ai.law.bodyTruncated')}</p> : null}
    </div>
  )
}
