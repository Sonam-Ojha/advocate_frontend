import { Archive, ChevronRight, FolderOpen, Lock, ScanText, Share2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, IconTile, type Tone } from '@/components/ui'
import { cn } from '@/lib/cn'
import { fileIcon, formatBytes, formatDateTime } from './format'
import type { AccessLevel, DocumentCategory, DocumentItem, TextStatus } from './types'

const textTone: Record<TextStatus, Tone> = {
  pending: 'neutral',
  processing: 'primary',
  completed: 'success',
  no_text: 'neutral',
  failed: 'danger',
  unavailable: 'warning',
  not_supported: 'neutral',
}

export function CategoryBadge({ category }: { category: DocumentCategory }) {
  const { t } = useTranslation()
  return <Badge tone="primary">{t(`documents.category.${category}`)}</Badge>
}

/** Searchable-text status of a version (OCR / text layer). */
export function TextStatusBadge({ status }: { status: TextStatus }) {
  const { t } = useTranslation()
  return (
    <Badge tone={textTone[status]} icon={ScanText} data-testid="text-status">
      {t(`documents.textStatus.${status}`)}
    </Badge>
  )
}

export function AccessBadge({ level }: { level: AccessLevel }) {
  const { t } = useTranslation()
  if (level !== 'restricted') return null
  return (
    <Badge tone="warning" icon={Lock}>
      {t('documents.access.restricted')}
    </Badge>
  )
}

/** File-type tile (PDF, image, Word, spreadsheet, text). */
export function FileTile({ extension, className }: { extension: string | null | undefined; className?: string }) {
  return <IconTile icon={fileIcon(extension)} tone={extension === 'pdf' ? 'danger' : 'primary'} size="sm" className={className} />
}

/** One row of a document list (advocate). */
export function DocumentRow({ item, to, showCase = true }: { item: DocumentItem; to: string; showCase?: boolean }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const meta = [
    showCase ? item.case.title : null,
    item.folder?.name,
    item.file ? `${item.file.extension.toUpperCase()} · ${formatBytes(item.file.size_bytes, lang)}` : null,
    item.file?.page_count ? t('documents.pages', { count: item.file.page_count }) : null,
    formatDateTime(item.updated_at, lang),
  ].filter(Boolean)

  return (
    <Link
      to={to}
      className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 px-4 py-3.5 transition-colors hover:bg-surface-muted focus-visible:bg-primary-soft focus-visible:outline-none sm:px-5"
    >
      <FileTile extension={item.file?.extension} />
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2">
          <span className="line-clamp-2 min-w-0 font-medium break-words text-foreground">{item.title}</span>
          <CategoryBadge category={item.category} />
          <AccessBadge level={item.access_level} />
          {item.shared_with.length > 0 ? (
            <Badge tone="success" icon={Share2}>
              {t('documents.sharedCount', { count: item.shared_with.length })}
            </Badge>
          ) : null}
          {item.archived_at ? (
            <Badge icon={Archive}>{t('practice.archivedBadge')}</Badge>
          ) : null}
        </span>
        <span className="mt-0.5 block truncate text-xs text-muted">{meta.join(' · ')}</span>
        {item.match ? <span className="mt-1 line-clamp-2 block text-xs text-foreground">{item.match}</span> : null}
        {item.tags.length > 0 ? (
          <span className="mt-1.5 flex flex-wrap gap-1">
            {item.tags.map((tag) => (
              <span key={tag} className="rounded-sm border border-border px-1.5 text-xs text-muted">
                #{tag}
              </span>
            ))}
          </span>
        ) : null}
      </span>
      <ChevronRight size={18} className="text-muted" aria-hidden />
    </Link>
  )
}

/** Folder chips above a case's documents: All, Unfiled and each folder with its count. */
export function FolderChips({
  folders,
  value,
  onChange,
  total,
}: {
  folders: { uuid: string; name: string; documents_count: number }[]
  value: string
  onChange: (value: string) => void
  total?: number
}) {
  const { t } = useTranslation()
  const chips = [
    { value: '', label: t('documents.folders.all'), count: total },
    { value: 'none', label: t('documents.folders.unfiled'), count: undefined },
    ...folders.map((f) => ({ value: f.uuid, label: f.name, count: f.documents_count })),
  ]
  return (
    <div role="group" aria-label={t('documents.folders.title')} className="flex flex-wrap gap-2">
      {chips.map((chip) => (
        <button
          key={chip.value || 'all'}
          type="button"
          aria-pressed={value === chip.value}
          onClick={() => onChange(chip.value)}
          className={cn(
            'inline-flex max-w-full items-center gap-1.5 rounded-control border px-3 py-1.5 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none',
            value === chip.value
              ? 'border-primary bg-primary-soft font-medium text-primary'
              : 'border-border bg-surface text-foreground hover:bg-surface-muted',
          )}
        >
          {chip.value !== '' && chip.value !== 'none' ? <FolderOpen size={14} aria-hidden className="shrink-0" /> : null}
          <span className="truncate">{chip.label}</span>
          {chip.count !== undefined ? <span className="text-xs text-muted">{chip.count}</span> : null}
        </button>
      ))}
    </div>
  )
}
