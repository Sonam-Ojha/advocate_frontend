import { Lightbulb, Sparkles, ThumbsUp, Vote } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Badge, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, FilterBar, PageHeader, Pagination, QueryStates, Select, useToast, type Tone } from '@/components/ui'
import { formatMonth } from '@/features/featureBoard/format'
import { useBoardVote, useFeatureBoard } from '@/features/featureBoard/queries'
import type { BoardItem, BoardStatus } from '@/features/featureBoard/types'
import { formError } from '@/features/auth/formErrors'
import { paths } from '@/routes/paths'

const STATUSES: BoardStatus[] = ['open', 'planned', 'in_progress', 'released']
const TONES: Record<BoardStatus, Tone> = { open: 'primary', planned: 'accent', in_progress: 'warning', released: 'success' }

/**
 * Advocates: the feature board (Phase 18, D7, docs/FEATURE_BOARD.md) — what is coming soon and the requests they can vote on (one vote
 * per person, taken back at any time). Clients see the board in the app.
 */
export function FeatureBoardPage() {
  const { t } = useTranslation()
  const [status, setStatus] = useState<BoardStatus | ''>('')
  const [sort, setSort] = useState<'top' | 'new'>('top')
  const [page, setPage] = useState(1)
  const query = useFeatureBoard({ status, sort, page })
  const f = 'featureBoard'

  return (
    <div className="flex flex-col gap-6" data-testid="feature-board">
      <PageHeader
        title={t(`${f}.title`)}
        description={t(`${f}.description`)}
        actions={
          <ButtonLink to={paths.advocate.feedback} variant="secondary" icon={Lightbulb}>
            {t(`${f}.suggest`)}
          </ButtonLink>
        }
      />
      {query.data && query.data.coming_soon.length > 0 ? (
        <Card role="region" aria-labelledby="coming-soon" data-testid="coming-soon">
          <CardHeader id="coming-soon" title={t(`${f}.comingSoon`)} description={t(`${f}.comingSoonHelp`)} />
          <CardBody>
            <ul className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {query.data.coming_soon.map((item) => (
                <li key={item.uuid}>
                  <BoardCard item={item} compact />
                </li>
              ))}
            </ul>
          </CardBody>
        </Card>
      ) : null}
      <FilterBar label={t(`${f}.all`)}>
        <Select label={t(`${f}.sortLabel`)} value={sort} onChange={(event) => { setSort(event.target.value as 'top' | 'new'); setPage(1) }}>
          <option value="top">{t(`${f}.sort.top`)}</option>
          <option value="new">{t(`${f}.sort.new`)}</option>
        </Select>
        <Select label={t(`${f}.statusLabel`)} value={status} onChange={(event) => { setStatus(event.target.value as BoardStatus | ''); setPage(1) }}>
          <option value="">{t(`${f}.anyStatus`)}</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {t(`${f}.statuses.${value}`)}
            </option>
          ))}
        </Select>
      </FilterBar>
      {query.data ? (
        query.data.items.length === 0 ? (
          <Card>
            <EmptyState icon={Vote} title={t(`${f}.empty`)} description={t(`${f}.emptyHelp`)} />
          </Card>
        ) : (
          <>
            <ul className="flex flex-col gap-3" aria-label={t(`${f}.listLabel`)}>
              {query.data.items.map((item) => (
                <li key={item.uuid}>
                  <BoardCard item={item} />
                </li>
              ))}
            </ul>
            <Pagination page={query.data.pagination.page} lastPage={query.data.pagination.last_page} total={query.data.pagination.total} perPage={query.data.pagination.per_page} onChange={setPage} />
          </>
        )
      ) : (
        <QueryStates skeleton="list" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      )}
    </div>
  )
}

function BoardCard({ item, compact = false }: { item: BoardItem; compact?: boolean }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const vote = useBoardVote()
  const f = 'featureBoard'
  const pending = vote.isPending && vote.variables?.uuid === item.uuid

  const toggle = () =>
    vote.mutate(
      { uuid: item.uuid, vote: !item.voted },
      { onError: (error) => toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? t('auth.genericError'), tone: 'danger' }) },
    )

  return (
    <div className="flex flex-wrap items-start gap-3 rounded-card border border-border bg-surface p-4" data-testid="board-item">
      <div className="flex min-w-0 basis-full flex-col gap-2 sm:flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={TONES[item.status]}>{t(`${f}.statuses.${item.status}`)}</Badge>
          {item.coming_soon && !compact ? (
            <Badge tone="accent" icon={Sparkles}>
              {t(`${f}.comingSoon`)}
            </Badge>
          ) : null}
          {item.expected ? <span className="text-xs text-muted">{t(`${f}.expected`, { date: formatMonth(item.expected, i18n.resolvedLanguage) })}</span> : null}
        </div>
        <h3 className="text-base font-semibold break-words text-foreground">{item.title}</h3>
        {item.description && !compact ? <p className="text-sm break-words whitespace-pre-line text-muted">{item.description}</p> : null}
      </div>
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium text-muted tabular-nums" data-testid="votes">
          {t(`${f}.votes`, { count: item.votes })}
        </span>
        {item.votable ? (
          <Button
            size="sm"
            variant={item.voted ? 'primary' : 'secondary'}
            icon={ThumbsUp}
            loading={pending}
            aria-pressed={item.voted}
            aria-label={item.voted ? t(`${f}.removeVote`, { title: item.title }) : t(`${f}.voteFor`, { title: item.title })}
            onClick={toggle}
          >
            {item.voted ? t(`${f}.voted`) : t(`${f}.vote`)}
          </Button>
        ) : (
          <span className="text-xs text-muted">{t(`${f}.closed`)}</span>
        )}
      </div>
    </div>
  )
}
