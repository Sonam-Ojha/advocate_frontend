import { CircleCheck, Scale, Send, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader, Pagination, QueryStates, SkeletonRows, Textarea, useToast, type Tone } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { errorText } from '@/features/chat/format'
import { formatDateTime } from '@/features/dashboard/format'
import { ConfirmAction } from '@/features/practice/components'
import { paths } from '@/routes/paths'
import { useAppealable, useMyAppeals, useSendAppeal, useWithdrawAppeal } from './queries'
import { STATEMENT_MAX, STATEMENT_MIN, type AppealableRemoval, type AppealableRestriction, type MyAppeal, type MyAppealStatus } from './types'

type Portal = 'advocate' // no client portal on the website (#190)

const STATUS_TONE: Record<MyAppealStatus, Tone> = { pending: 'warning', upheld: 'neutral', overturned: 'success', withdrawn: 'neutral' }

/**
 * Phase 16: an advocate's or client's own moderation appeals. What can be appealed (their restrictions in force and their
 * removed posts or comments), a new appeal with a statement, and their appeals with the moderators' decisions. Appeals
 * stay possible whatever the subscription state.
 */
export function AppealsPage({ portal }: { portal: Portal }) {
  const { t } = useTranslation()
  return (
    <div className="flex flex-col gap-6" data-testid="appeals-page">
      <PageHeader
        breadcrumbs={[{ label: t('account.title'), to: paths[portal].settings }]}
        title={t('appealsUser.title')}
        description={t('appealsUser.description')}
      />
      <Appealable />
      <MyAppeals />
    </div>
  )
}

/** The settings card that leads to the appeals page (advocates; clients use the mobile app). */
export function AppealsSettingsCard({ portal }: { portal: Portal }) {
  const { t } = useTranslation()
  return (
    <Card role="region" aria-labelledby="appeals-settings-heading">
      <CardHeader id="appeals-settings-heading" title={t('appealsUser.title')} description={t('appealsUser.cardDescription')} />
      <CardBody className="flex flex-wrap gap-2">
        <ButtonLink to={paths[portal].appeals} variant="secondary" icon={Scale}>
          {t('appealsUser.open')}
        </ButtonLink>
      </CardBody>
    </Card>
  )
}

function Appealable() {
  const { t } = useTranslation()
  const query = useAppealable()
  const data = query.data
  return (
    <Card role="region" aria-labelledby="appealable-heading" data-testid="appealable">
      <CardHeader id="appealable-heading" title={t('appealsUser.appealableTitle')} description={t('appealsUser.appealableHint')} />
      <CardBody>
        {!data ? (
          query.isError ? (
            <QueryStates isPending={false} isError error={query.error} onRetry={() => void query.refetch()} />
          ) : (
            <SkeletonRows rows={2} label={t('ui.loading')} avatar={false} />
          )
        ) : data.restrictions.length === 0 && data.removals.length === 0 ? (
          <EmptyState icon={CircleCheck} tone="neutral" title={t('appealsUser.nothing')} description={t('appealsUser.nothingHint')} as="h3" />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {data.restrictions.map((item) => (
              <AppealableRow key={`r-${item.uuid}`} kind="restriction" item={item} />
            ))}
            {data.removals.map((item) => (
              <AppealableRow key={`a-${item.uuid}`} kind="action" item={item} />
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

function AppealableRow({ kind, item }: { kind: 'restriction'; item: AppealableRestriction } | { kind: 'action'; item: AppealableRemoval }) {
  const { t, i18n } = useTranslation()
  const send = useSendAppeal()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [statement, setStatement] = useState('')
  const language = i18n.resolvedLanguage
  const date = (value: string | null) => (value ? formatDateTime(value, language) : null)
  const errors = fieldErrors(send.error)
  const general = errorText(send.error, t)
  const short = statement.trim().length < STATEMENT_MIN

  const title =
    kind === 'restriction'
      ? t('appealsUser.restriction', { kind: t(`moderation.restrictionKinds.${item.kind}`) })
      : t('appealsUser.removal', { type: t(`appealsUser.contentTypes.${item.content_type ?? 'post'}`, { defaultValue: item.content_type ?? '' }) })
  const meta =
    kind === 'restriction'
      ? [date(item.starts_at) ? t('appealsUser.since', { date: date(item.starts_at) }) : null, item.ends_at ? t('appealsUser.until', { date: date(item.ends_at) }) : t('moderation.record.untilLifted')]
      : [item.title, date(item.removed_at) ? t('appealsUser.removedAt', { date: date(item.removed_at) }) : null]

  return (
    <li className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0" data-testid="appealable-row">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 basis-full sm:flex-1">
          <p className="text-sm font-semibold break-words text-foreground">{title}</p>
          <p className="mt-1 text-xs break-words text-muted">{meta.filter(Boolean).join(' · ')}</p>
          {item.reason ? <p className="mt-1 text-sm break-words text-foreground">{t('appealsUser.reason', { reason: item.reason })}</p> : null}
        </div>
        {item.open_appeal ? (
          <Badge tone="warning">{t('appealsUser.waiting')}</Badge>
        ) : !open ? (
          <Button size="sm" variant="secondary" icon={Scale} onClick={() => setOpen(true)}>
            {t('appealsUser.appeal')}
          </Button>
        ) : null}
      </div>
      {open && !item.open_appeal ? (
        <form
          className="flex flex-col gap-3 rounded-control bg-surface-muted p-3"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            if (short) return
            send.mutate(
              { subject_type: kind, subject: item.uuid, statement: statement.trim() },
              {
                onSuccess: () => {
                  setOpen(false)
                  setStatement('')
                  toast.show({ title: t('appealsUser.sent'), tone: 'success' })
                },
              },
            )
          }}
        >
          <Textarea
            label={t('appealsUser.statement')}
            hint={t('appealsUser.statementHint', { min: STATEMENT_MIN, max: STATEMENT_MAX })}
            rows={4}
            maxLength={STATEMENT_MAX}
            value={statement}
            onChange={(event) => setStatement(event.target.value)}
            error={errors.statement}
          />
          {general ? (
            <Alert tone="danger" role="alert">
              {general}
            </Alert>
          ) : null}
          <div className="flex flex-wrap justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
              {t('chat.cancel')}
            </Button>
            <Button size="sm" type="submit" icon={Send} disabled={short} loading={send.isPending}>
              {t('appealsUser.send')}
            </Button>
          </div>
        </form>
      ) : null}
    </li>
  )
}

function MyAppeals() {
  const { t } = useTranslation()
  const [page, setPage] = useState(1)
  const query = useMyAppeals(page)
  const data = query.data
  return (
    <Card role="region" aria-labelledby="my-appeals-heading" data-testid="my-appeals">
      <CardHeader id="my-appeals-heading" title={t('appealsUser.mineTitle')} />
      <CardBody className="flex flex-col gap-4">
        {!data ? (
          query.isError ? (
            <QueryStates isPending={false} isError error={query.error} onRetry={() => void query.refetch()} />
          ) : (
            <SkeletonRows rows={2} label={t('ui.loading')} avatar={false} />
          )
        ) : data.items.length === 0 ? (
          <p className="text-sm text-muted">{t('appealsUser.none')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {data.items.map((appeal) => (
              <AppealRow key={`${appeal.uuid}-${appeal.status}`} appeal={appeal} />
            ))}
          </ul>
        )}
        {data && data.pagination.last_page > 1 ? (
          <Pagination page={data.pagination.page} lastPage={data.pagination.last_page} total={data.pagination.total} perPage={data.pagination.per_page} onChange={setPage} />
        ) : null}
      </CardBody>
    </Card>
  )
}

function AppealRow({ appeal }: { appeal: MyAppeal }) {
  const { t, i18n } = useTranslation()
  const withdraw = useWithdrawAppeal()
  const toast = useToast()
  const language = i18n.resolvedLanguage
  const about =
    appeal.subject_type === 'restriction'
      ? t('appealsUser.restriction', { kind: appeal.restriction_kind ? t(`moderation.restrictionKinds.${appeal.restriction_kind}`) : '' })
      : t('appealsUser.removal', { type: t(`appealsUser.contentTypes.${appeal.content_type ?? 'post'}`, { defaultValue: appeal.content_type ?? '' }) })
  const general = errorText(withdraw.error, t)
  return (
    <li className="flex flex-col gap-2 py-4 first:pt-0 last:pb-0" data-testid="my-appeal">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 basis-full sm:flex-1">
          <p className="text-sm font-semibold break-words text-foreground">{about}</p>
          <p className="mt-1 text-xs text-muted">{appeal.created_at ? t('appealsUser.sentAt', { date: formatDateTime(appeal.created_at, language) }) : null}</p>
        </div>
        <Badge tone={STATUS_TONE[appeal.status]}>{t(`appealsUser.statuses.${appeal.status}`)}</Badge>
      </div>
      <p className="text-sm break-words whitespace-pre-line text-foreground">{appeal.statement}</p>
      {appeal.decision_reason ? (
        <p className="rounded-control bg-surface-muted p-3 text-sm break-words whitespace-pre-line text-foreground">
          <span className="font-medium">{t('appealsUser.decision')}</span> {appeal.decision_reason}
        </p>
      ) : null}
      {general ? (
        <Alert tone="danger" role="alert">
          {general}
        </Alert>
      ) : null}
      {appeal.status === 'pending' ? (
        <div>
          <ConfirmAction
            label={t('appealsUser.withdraw')}
            question={t('appealsUser.withdrawQuestion')}
            confirmLabel={t('appealsUser.withdraw')}
            icon={Undo2}
            variant="ghost"
            pending={withdraw.isPending}
            onConfirm={() => withdraw.mutate(appeal.uuid, { onSuccess: () => void toast.show({ title: t('appealsUser.withdrawn'), tone: 'success' }) })}
          />
        </div>
      ) : null}
    </li>
  )
}
