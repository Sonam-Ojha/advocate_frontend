import { BookOpen, ChevronDown, ExternalLink, FileText, ShieldCheck, TriangleAlert, X } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, IconButton, SkeletonRows } from '@/components/ui'
import { formatDate } from '@/features/practice/format'
import { paths } from '@/routes/paths'
import { useRepealLine } from './lawFormat'
import { AmendmentsList, JudgmentBody, LawBadges, SectionsList } from './LibraryFacts'
import { useAiLibraryEntry } from './queries'
import type { AiCitation, AiMessage, AiSource } from './types'

const linkClass = 'inline-flex items-center gap-1 font-medium text-primary hover:underline focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none'

/** Opens an official source in a new tab (library entries name where their text came from). */
function OfficialLink({ url, label }: { url: string; label: string }) {
  return (
    <a href={url} target="_blank" rel="noopener noreferrer" className={linkClass}>
      <ExternalLink size={12} aria-hidden />
      {label}
    </a>
  )
}

/**
 * A library entry opened from a verified citation: the cited section (or the
 * judgment's details and summary) as plain text, with its official source.
 */
export function LibraryEntryPanel({ uuid, section, onClose }: { uuid: string; section: string; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const query = useAiLibraryEntry(uuid, section)
  const entry = query.data
  const headingId = useId()
  const repeal = useRepealLine()

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2 rounded-control border border-border bg-surface p-3" data-testid="ai-library-entry">
      <div className="flex items-start justify-between gap-2">
        <h5 id={headingId} className="min-w-0 text-sm font-semibold break-words text-foreground">
          {entry ? entry.title : t('ai.library.loading')}
        </h5>
        <IconButton icon={X} label={t('ai.library.close')} onClick={onClose} className="-mt-2 -mr-2 shrink-0" />
      </div>
      {!entry ? (
        query.isError ? (
          <p className="text-xs text-danger-strong">{t('ai.library.error')}</p>
        ) : (
          <SkeletonRows rows={3} avatar={false} label={t('ai.library.loading')} />
        )
      ) : (
        <div className="flex max-h-80 flex-col gap-3 overflow-y-auto text-sm">
          {entry.kind === 'judgment' ? (
            <p className="text-xs break-words text-muted">
              {[
                entry.citations.length > 0 ? entry.citations.join('; ') : entry.case_number,
                entry.court,
                entry.decided_on ? formatDate(entry.decided_on, i18n.resolvedLanguage) : null,
                entry.bench,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          ) : null}
          {entry.status === 'repealed' || entry.text_status === 'link_only' ? (
            <p className="flex flex-wrap items-center gap-2 text-xs text-muted">
              <LawBadges status={entry.status} textStatus={entry.text_status} />
              <span className="min-w-0 break-words">{repeal(entry)}</span>
            </p>
          ) : null}
          {entry.summary ? <p className="whitespace-pre-wrap text-foreground">{entry.summary}</p> : null}
          {entry.sections.length > 0 ? (
            <SectionsList sections={entry.sections} />
          ) : entry.kind === 'act' ? (
            <p className="text-xs text-muted">{t(entry.text_status === 'link_only' ? 'ai.law.linkOnlyHint' : 'ai.library.noSection', { title: entry.title })}</p>
          ) : null}
          {section === '' ? <AmendmentsList amendments={entry.amendments ?? []} /> : null}
          {entry.body ? <JudgmentBody body={entry.body} truncated={entry.body_truncated} /> : null}
          {entry.source_url ? (
            <p className="text-xs">
              <OfficialLink url={entry.source_url} label={t('ai.library.officialSource')} />
            </p>
          ) : null}
          {entry.attribution ? <p className="text-xs break-words text-muted">{[entry.attribution, entry.license].filter(Boolean).join(' · ')}</p> : null}
        </div>
      )}
    </section>
  )
}

function CitationItem({ citation }: { citation: AiCitation }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const repeal = useRepealLine()
  const source = citation.status === 'verified' ? citation.source : null
  // What the library knows about the act named, verified or not (repealed, only a link, its official page).
  const law = citation.law ?? null
  const repealLine = law ? repeal(law) : null
  const detail = source ? [source.title, source.section ? t('ai.library.section', { number: source.section }) : null, source.heading, source.citation].filter(Boolean) : []

  return (
    <li className="flex flex-col gap-1.5 py-2 first:pt-0 last:pb-0" data-testid="ai-citation" data-status={citation.status}>
      <div className="flex flex-wrap items-center gap-2">
        {citation.status === 'verified' ? (
          <Badge tone="success" icon={ShieldCheck}>
            {t('ai.citations.verified')}
          </Badge>
        ) : (
          <Badge tone="warning" icon={TriangleAlert}>
            {t('ai.citations.notVerified')}
          </Badge>
        )}
        {law ? <LawBadges status={law.status} textStatus={source ? undefined : law.text_status} /> : null}
        {source?.section_status ? <Badge tone="warning">{t(`ai.law.sectionStatus.${source.section_status}`, { defaultValue: source.section_status })}</Badge> : null}
        <span className="min-w-0 font-medium break-words text-foreground">{citation.text}</span>
      </div>
      {repealLine ? (
        <p className="text-xs break-words text-danger-strong" data-testid="ai-citation-repealed">
          {t('ai.law.actLine', { title: law?.title, line: repealLine })}
        </p>
      ) : null}
      {source ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
          <span className="min-w-0 break-words">{t(source.type === 'library' ? 'ai.citations.inLibrary' : 'ai.citations.inDocument', { source: detail.join(' · ') })}</span>
          {source.type === 'library' ? (
            <button type="button" className={linkClass} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
              <BookOpen size={12} aria-hidden />
              {open ? t('ai.citations.hide') : t('ai.citations.openLibrary')}
            </button>
          ) : (
            <Link to={paths.advocate.document(source.uuid)} className={linkClass}>
              <FileText size={12} aria-hidden />
              {t('ai.citations.openDocument')}
            </Link>
          )}
        </div>
      ) : law ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted" data-testid="ai-citation-law">
          <span className="min-w-0 break-words">{t(law.text_status === 'link_only' ? 'ai.law.linkOnlyHint' : 'ai.law.sectionMissing', { title: law.title })}</span>
          {law.url ? <OfficialLink url={law.url} label={t('ai.library.officialSource')} /> : null}
        </div>
      ) : (
        <p className="text-xs text-muted">{t('ai.citations.notVerifiedHint')}</p>
      )}
      {open && source ? <LibraryEntryPanel uuid={source.uuid} section={source.section ?? citation.section ?? ''} onClose={() => setOpen(false)} /> : null}
    </li>
  )
}

/** Legal references found in an answer, each marked verified or "not verified — check the source". */
export function CitationsList({ message }: { message: AiMessage }) {
  const { t } = useTranslation()
  const citations = message.citations ?? []
  if (citations.length === 0) return null
  const verified = message.verification?.verified ?? citations.filter((c) => c.status === 'verified').length
  const notVerified = message.verification?.not_verified ?? citations.length - verified

  return (
    <section aria-label={t('ai.citations.title')} className="flex flex-col gap-2 rounded-control border border-border bg-surface p-3 text-sm" data-testid="ai-citations">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="text-sm font-semibold text-foreground">{t('ai.citations.title')}</h4>
        <p className="text-xs text-muted" data-testid="ai-verification">
          {t('ai.citations.summary', { verified, notVerified })}
        </p>
      </div>
      <ul className="flex flex-col divide-y divide-border">
        {citations.map((citation, index) => (
          <CitationItem key={`${citation.text}-${index}`} citation={citation} />
        ))}
      </ul>
    </section>
  )
}

function SourceLink({ source }: { source: AiSource }) {
  const { t } = useTranslation()
  if (source.type === 'document') {
    return (
      <Link to={paths.advocate.document(source.uuid)} className={linkClass}>
        <FileText size={12} aria-hidden />
        {t('ai.sources.openDocument')}
      </Link>
    )
  }
  if (source.type === 'case') {
    return (
      <Link to={paths.advocate.case(source.uuid)} className={linkClass}>
        {t('ai.sources.openCase')}
      </Link>
    )
  }
  return source.url ? <OfficialLink url={source.url} label={t('ai.library.officialSource')} /> : null
}

/** What the model was given for this answer (collapsed by default). */
export function SourcesList({ sources }: { sources: AiSource[] }) {
  const { t } = useTranslation()
  if (sources.length === 0) return null
  return (
    <details className="group rounded-control border border-border bg-surface text-sm" data-testid="ai-sources">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 text-xs font-semibold text-muted focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none">
        <span className="group-open:hidden">{t('ai.sources.title', { count: sources.length })}</span>
        <span className="hidden group-open:inline">{t('ai.sources.hide')}</span>
        <ChevronDown size={14} aria-hidden className="transition-transform group-open:rotate-180" />
      </summary>
      <ul className="flex flex-col divide-y divide-border border-t border-border px-3">
        {sources.map((source, index) => (
          <li key={`${source.type}-${source.uuid}-${source.label}-${index}`} className="flex flex-col gap-1 py-2" data-testid="ai-source">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <Badge>{t(`ai.sources.type.${source.type}`)}</Badge>
              <span className="font-medium break-words text-foreground">
                {source.label ? `${source.label} · ` : ''}
                {source.title}
              </span>
            </p>
            {source.excerpt ? <p className="text-xs break-words whitespace-pre-wrap text-muted">{source.excerpt}</p> : null}
            <p className="text-xs">
              <SourceLink source={source} />
            </p>
          </li>
        ))}
      </ul>
    </details>
  )
}
