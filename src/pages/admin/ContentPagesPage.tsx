import { ExternalLink, ShieldCheck } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, PageHeader, QueryStates, Table, type TableColumn } from '@/components/ui'
import { useCmsPages } from '@/features/admin/content/queries'
import type { CmsPageOverview } from '@/features/admin/content/types'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'

/** Super Admin: the content pages (Phase 16, D10) — the published version and the draft of each page. */
export function ContentPagesPage() {
  const { t, i18n } = useTranslation()
  const query = useCmsPages()
  const language = i18n.resolvedLanguage

  const columns: TableColumn<CmsPageOverview>[] = [
    {
      key: 'page',
      header: t('adminContent.pages.table.page'),
      cell: (page) => (
        <div className="min-w-40">
          <Link to={paths.admin.page(page.key)} className="font-medium text-foreground hover:text-primary hover:underline">
            {t(`adminContent.pages.keys.${page.key}`)}
          </Link>
          {page.is_policy ? (
            <p className="mt-1">
              <Badge icon={ShieldCheck} tone="accent">
                {t('adminContent.pages.policy')}
              </Badge>
            </p>
          ) : null}
        </div>
      ),
    },
    {
      key: 'published',
      header: t('adminContent.pages.table.published'),
      cell: (page) =>
        page.published ? (
          <div className="min-w-40">
            <p className="text-foreground">{t('adminContent.pages.versionN', { version: page.published.version })}</p>
            <p className="text-xs text-muted">{formatDateTime(page.published.published_at, language)}</p>
            {!page.published.has_hindi ? <p className="text-xs text-muted">{t('adminContent.pages.englishOnly')}</p> : null}
          </div>
        ) : (
          <Badge tone="neutral">{t('adminContent.pages.notPublished')}</Badge>
        ),
    },
    {
      key: 'draft',
      header: t('adminContent.pages.table.draft'),
      hideBelow: 'sm',
      cell: (page) =>
        page.draft ? (
          <div>
            <Badge tone="warning">{t('adminContent.pages.versionN', { version: page.draft.version })}</Badge>
            <p className="text-xs text-muted">{formatDateTime(page.draft.updated_at, language)}</p>
          </div>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: 'versions',
      header: t('adminContent.pages.table.versions'),
      hideBelow: 'md',
      align: 'right',
      cell: (page) => <span className="text-muted-strong">{page.versions}</span>,
    },
    {
      key: 'public',
      header: <span className="sr-only">{t('adminContent.pages.table.public')}</span>,
      align: 'right',
      hideBelow: 'md',
      cell: (page) =>
        page.published ? (
          <Link
            to={paths.publicPage(page.key)}
            target="_blank"
            rel="noopener"
            className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline"
            aria-label={t('adminContent.pages.openPublic', { page: t(`adminContent.pages.keys.${page.key}`) })}
          >
            <ExternalLink size={14} aria-hidden />
            {t('adminContent.pages.public')}
          </Link>
        ) : null,
    },
  ]

  return (
    <div className="flex flex-col gap-6" data-testid="admin-pages">
      <PageHeader title={t('adminContent.pages.title')} description={t('adminContent.pages.description')} />
      {!query.data ? (
        <QueryStates skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <Table<CmsPageOverview> caption={t('adminContent.pages.title')} columns={columns} rows={query.data.items} rowKey={(row) => row.key} />
      )}
    </div>
  )
}
