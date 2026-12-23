import { FilePlus2, FileText, Search } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { ButtonLink, Card, EmptyState, PageHeader, Pagination, Select, SearchField, useFilterPanel } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { DocumentRow } from '@/features/documents/components'
import { useDocuments } from '@/features/documents/queries'
import { DOCUMENT_CATEGORIES, FILE_TYPES, TEXT_STATUSES } from '@/features/documents/types'
import { ListToolbar, QueryState } from '@/features/practice/components'
import { useDebouncedValue, useListParams } from '@/features/practice/hooks'
import { useCases } from '@/features/practice/queries'
import { paths } from '@/routes/paths'

const KEYS = ['q', 'case', 'category', 'type', 'shared', 'text', 'state', 'sort'] as const

/** Advocate: every document they can open, with search (titles, tags, file names and extracted text) and filters. */
export function DocumentsPage() {
  const { t } = useTranslation()
  const filterPanel = useFilterPanel('documents-filters')
  const { can } = useCurrentPractice()
  const { values, page, set, setPage } = useListParams(KEYS, { state: 'active', sort: 'recent' })
  const [search, setSearch] = useState(values.q)
  const q = useDebouncedValue(search)
  useEffect(() => {
    if (q !== values.q) set('q', q)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only react to the debounced text
  }, [q])

  const query = useDocuments({ ...values, page })
  // The 50 most recently updated cases (the API's page limit) for the case filter.
  const cases = useCases({ per_page: 50, sort: 'recent', state: 'all' })
  const data = query.data
  const filtered = Boolean(values.q || values.case || values.category || values.type || values.shared || values.text || values.state !== 'active')

  return (
    <div className="flex flex-col gap-6" data-testid="documents-page">
      <PageHeader
        title={t('documents.title')}
        actions={
          <>
            {filterPanel.button}
            {can('documents.upload') ? (
              <ButtonLink to={paths.advocate.newDocument()} icon={FilePlus2}>
                {t('documents.add')}
              </ButtonLink>
            ) : null}
          </>
        }
      />

      {/* Seven filters: two per row on phones too, so the list is not pushed far below the fold. */}
      {filterPanel.wrap(
        <ListToolbar className="grid-cols-2">
          <SearchField
            showLabel
            label={t('documents.search')}
            placeholder={t('documents.searchPlaceholder')}
            value={search}
            onChange={setSearch}
            className="sm:col-span-2 lg:min-w-72 lg:flex-1"
          />
          <Select label={t('documents.filters.case')} value={values.case} onChange={(e) => set('case', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            {(cases.data?.items ?? []).map((c) => (
              <option key={c.uuid} value={c.uuid}>
                {c.title}
              </option>
            ))}
          </Select>
          <Select label={t('documents.fields.category')} value={values.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            {DOCUMENT_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {t(`documents.category.${c}`)}
              </option>
            ))}
          </Select>
          <Select label={t('documents.filters.type')} value={values.type} onChange={(e) => set('type', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            {FILE_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`documents.fileType.${type}`)}
              </option>
            ))}
          </Select>
          <Select label={t('documents.filters.shared')} value={values.shared} onChange={(e) => set('shared', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            <option value="yes">{t('documents.filters.sharedYes')}</option>
            <option value="no">{t('documents.filters.sharedNo')}</option>
          </Select>
          <Select label={t('documents.filters.text')} value={values.text} onChange={(e) => set('text', e.target.value)}>
            <option value="">{t('practice.filters.any')}</option>
            {TEXT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {t(`documents.textStatus.${status}`)}
              </option>
            ))}
          </Select>
          <Select label={t('practice.filters.state')} value={values.state} onChange={(e) => set('state', e.target.value)}>
            <option value="active">{t('practice.filters.stateActive')}</option>
            <option value="archived">{t('practice.filters.stateArchived')}</option>
            <option value="all">{t('practice.filters.stateAll')}</option>
          </Select>
          <Select label={t('practice.filters.sort')} value={values.sort} onChange={(e) => set('sort', e.target.value)} className="col-span-2">
            <option value="recent">{t('practice.filters.sortRecent')}</option>
            <option value="created">{t('practice.filters.sortCreated')}</option>
            <option value="title">{t('practice.filters.sortTitle')}</option>
          </Select>
        </ListToolbar>
      )}

      <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />

      {data ? (
        <Card className="overflow-hidden">
          {data.items.length === 0 ? (
            filtered ? (
              <EmptyState icon={Search} title={t('documents.noMatchesTitle')} description={t('practice.noMatches')} />
            ) : (
              <EmptyState
                icon={FileText}
                title={t('documents.emptyTitle')}
                description={t('documents.emptyDescription')}
                action={
                  can('documents.upload') ? (
                    <ButtonLink to={paths.advocate.newDocument()} icon={FilePlus2}>
                      {t('documents.add')}
                    </ButtonLink>
                  ) : undefined
                }
              />
            )
          ) : (
            <ul className="divide-y divide-border" aria-label={t('documents.title')}>
              {data.items.map((item) => (
                <li key={item.uuid}>
                  <DocumentRow item={item} to={paths.advocate.document(item.uuid)} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      ) : null}

      {data ? (
        <Pagination
          page={data.pagination.page}
          lastPage={data.pagination.last_page}
          total={data.pagination.total}
          perPage={data.pagination.per_page}
          onChange={setPage}
        />
      ) : null}
    </div>
  )
}
