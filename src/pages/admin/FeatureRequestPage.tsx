import { GitMerge, MessageSquareText, Pencil, RefreshCw, Sparkles, ThumbsUp } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Alert, Badge, Button, Card, CardBody, CardHeader, PageHeader, QueryStates, SearchField, Select, useToast } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { BOARD_STATUSES } from '@/features/admin/control/constants'
import { BoardStatusBadge, FeatureRequestForm, type FeatureRequestInput } from '@/features/admin/control/FeatureBoard'
import { formatMonth } from '@/features/featureBoard/format'
import { useControlWrite, useFeatureBoardAdmin, useFeatureRequestAdmin } from '@/features/admin/control/queries'
import { ReasonDialog } from '@/features/admin/control/ReasonDialog'
import type { AdminFeatureRequest, FeatureRequestStatus } from '@/features/admin/control/types'
import { formatDateTime } from '@/features/dashboard/format'
import { useDebouncedValue } from '@/features/practice/hooks'
import { paths } from '@/routes/paths'

/** Super Admin: one feature board item — details (en + hi), status with a reason, merge into another item (votes move). */
export function FeatureRequestPage() {
  const { uuid = '' } = useParams()
  const { t } = useTranslation()
  const query = useFeatureRequestAdmin(uuid)
  return (
    <div className="flex flex-col gap-6" data-testid="feature-request">
      {query.data ? (
        <RequestView key={query.data.updated_at ?? query.data.uuid} item={query.data} />
      ) : (
        <>
          <PageHeader title={t('adminControl.board.title')} breadcrumbs={[{ label: t('adminControl.board.detail.back'), to: paths.admin.featureBoard }]} />
          <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.featureBoard} />
        </>
      )}
    </div>
  )
}

function RequestView({ item }: { item: AdminFeatureRequest }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const editable = can('feature_board.edit') && item.status !== 'merged'
  const [editing, setEditing] = useState(false)
  const [statusOpen, setStatusOpen] = useState(false)
  const [mergeOpen, setMergeOpen] = useState(false)
  const [nextStatus, setNextStatus] = useState<FeatureRequestStatus>(item.status === 'merged' ? 'open' : item.status)
  const [mergeSearch, setMergeSearch] = useState('')
  const [mergeInto, setMergeInto] = useState('')
  const term = useDebouncedValue(mergeSearch.trim(), 300)
  const candidates = useFeatureBoardAdmin({ search: term, page: 1 }, mergeOpen)
  const d = 'adminControl.board.detail'

  const update = useControlWrite((input: FeatureRequestInput) => ({ path: `/admin/feature-board/${item.uuid}`, method: 'PATCH', body: input }))
  const status = useControlWrite((vars: { status: FeatureRequestStatus; reason: string }) => ({ path: `/admin/feature-board/${item.uuid}/status`, method: 'POST', body: vars }))
  const merge = useControlWrite<{ into: string; reason: string }, AdminFeatureRequest>((vars) => ({ path: `/admin/feature-board/${item.uuid}/merge`, method: 'POST', body: vars }))
  const done = (message: string | null | undefined) => toast.show({ title: message ?? t('adminControl.common.saved'), tone: 'success' })
  const options = (candidates.data?.items ?? []).filter((other) => other.uuid !== item.uuid && other.status !== 'merged')

  return (
    <>
      <PageHeader
        title={item.title_en}
        breadcrumbs={[{ label: t(`${d}.back`), to: paths.admin.featureBoard }]}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <BoardStatusBadge status={item.status} />
            {item.coming_soon ? (
              <Badge tone="accent" icon={Sparkles}>
                {t('adminControl.board.comingSoon')}
              </Badge>
            ) : null}
            <Badge tone="neutral">{t(`adminControl.board.audiences.${item.audience}`)}</Badge>
          </div>
        }
        actions={
          editable ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)} disabled={editing}>
                {t(`${d}.edit`)}
              </Button>
              <Button variant="secondary" icon={RefreshCw} onClick={() => setStatusOpen(true)}>
                {t(`${d}.status`)}
              </Button>
              <Button variant="ghost" icon={GitMerge} onClick={() => setMergeOpen(true)}>
                {t(`${d}.merge`)}
              </Button>
            </div>
          ) : undefined
        }
      />
      {item.status === 'merged' && item.merged_into ? (
        <Alert tone="info" title={t(`${d}.mergedInto`)}>
          <Link to={paths.admin.featureRequest(item.merged_into)} className="font-medium text-primary hover:underline">
            {t(`${d}.openMerged`)}
          </Link>
        </Alert>
      ) : null}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title={editing ? t(`${d}.edit`) : t('adminControl.board.columns.title')} />
          <CardBody>
            {editing ? (
              <FeatureRequestForm
                initial={item}
                submitLabel={t('adminControl.common.save')}
                pending={update.isPending}
                error={update.error}
                onCancel={() => { setEditing(false); update.reset() }}
                onSubmit={(input) => update.mutate(input, { onSuccess: ({ message }) => { setEditing(false); done(message) } })}
              />
            ) : (
              <dl className="grid grid-cols-1 gap-4 text-sm md:grid-cols-2">
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted">{t('adminControl.board.fields.titleEn')}</dt>
                  <dd className="break-words text-foreground">{item.title_en}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted">{t('adminControl.board.fields.titleHi')}</dt>
                  <dd className="break-words text-foreground" lang="hi">{item.title_hi || '—'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted">{t('adminControl.board.fields.descriptionEn')}</dt>
                  <dd className="whitespace-pre-line break-words text-foreground">{item.description_en || '—'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted">{t('adminControl.board.fields.descriptionHi')}</dt>
                  <dd className="whitespace-pre-line break-words text-foreground" lang="hi">{item.description_hi || '—'}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs font-medium text-muted">{t('adminControl.board.columns.expected')}</dt>
                  <dd className="text-foreground">{formatMonth(item.expected, i18n.resolvedLanguage) || '—'}</dd>
                </div>
                {item.released_at ? (
                  <div className="min-w-0">
                    <dt className="text-xs font-medium text-muted">{t('adminControl.board.statuses.released')}</dt>
                    <dd className="text-foreground">{t(`${d}.releasedAt`, { date: formatDateTime(item.released_at, i18n.resolvedLanguage) })}</dd>
                  </div>
                ) : null}
              </dl>
            )}
          </CardBody>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader title={t(`${d}.votes`)} />
            <CardBody className="flex flex-col gap-2">
              <p className="flex items-center gap-2 text-3xl font-semibold text-foreground tabular-nums" data-testid="vote-count">
                <ThumbsUp size={22} aria-hidden className="text-primary" />
                {item.votes}
              </p>
              {item.votes_by_role ? <p className="text-sm text-muted">{t(`${d}.votesByRole`, item.votes_by_role)}</p> : null}
            </CardBody>
          </Card>
          {item.source_feedback ? (
            <Card>
              <CardHeader title={t(`${d}.fromFeedback`)} />
              <CardBody>
                <Link to={paths.admin.feedbackItem(item.source_feedback.uuid)} className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
                  <MessageSquareText size={16} aria-hidden />
                  {item.source_feedback.title}
                </Link>
              </CardBody>
            </Card>
          ) : null}
        </div>
      </div>

      <ReasonDialog
        open={statusOpen}
        title={t(`${d}.statusTitle`)}
        description={t(`${d}.statusHelp`)}
        confirmLabel={t(`${d}.status`)}
        loading={status.isPending}
        error={status.error}
        onCancel={() => { setStatusOpen(false); status.reset() }}
        onConfirm={(reason) => status.mutate({ status: nextStatus, reason }, { onSuccess: ({ message }) => { setStatusOpen(false); done(message) } })}
      >
        <Select label={t(`${d}.newStatus`)} value={nextStatus} onChange={(event) => setNextStatus(event.target.value as FeatureRequestStatus)}>
          {BOARD_STATUSES.filter((value) => value !== 'merged').map((value) => (
            <option key={value} value={value}>
              {t(`adminControl.board.statuses.${value}`)}
            </option>
          ))}
        </Select>
      </ReasonDialog>

      <ReasonDialog
        open={mergeOpen}
        title={t(`${d}.mergeTitle`)}
        description={t(`${d}.mergeHelp`)}
        confirmLabel={t(`${d}.mergeConfirm`)}
        tone="danger"
        loading={merge.isPending}
        error={merge.error}
        onCancel={() => { setMergeOpen(false); merge.reset() }}
        onConfirm={(reason) => {
          if (mergeInto === '') return
          merge.mutate({ into: mergeInto, reason }, { onSuccess: ({ message }) => { setMergeOpen(false); done(message) } })
        }}
      >
        <SearchField label={t(`${d}.mergeSearch`)} value={mergeSearch} onChange={setMergeSearch} showLabel />
        {options.length > 0 ? (
          <Select label={t(`${d}.mergeTarget`)} value={mergeInto} onChange={(event) => setMergeInto(event.target.value)} required>
            <option value="">—</option>
            {options.map((other) => (
              <option key={other.uuid} value={other.uuid}>
                {`${other.title_en} (${other.votes})`}
              </option>
            ))}
          </Select>
        ) : (
          <p className="text-sm text-muted">{t(`${d}.mergeNoResults`)}</p>
        )}
      </ReasonDialog>
    </>
  )
}
