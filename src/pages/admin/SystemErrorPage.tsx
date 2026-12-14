import { CheckCircle2, EyeOff, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, PageHeader, QueryStates, Table, Textarea, useToast, type TableColumn } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { useControlWrite } from '@/features/admin/control/queries'
import { ERROR_STATUS_TONES } from '@/features/admin/system/errors'
import { useSystemError } from '@/features/admin/system/queries'
import type { ErrorGroupDetail, ErrorOccurrence, ErrorStatus } from '@/features/admin/system/types'
import { formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { paths } from '@/routes/paths'

/**
 * Super Admin: one error group (Phase 19, D9): the cleaned message (plain text), where it happens, counts and the latest 50 occurrences
 * (time, route, role, platform, app version; never a user or an address). Resolve, ignore or reopen with an optional note (`system.edit`).
 */
export function SystemErrorPage() {
  const { uuid } = useParams()
  const { t } = useTranslation()
  const query = useSystemError(uuid)
  const e = 'adminSystem.errors'
  return (
    <div className="flex flex-col gap-6" data-testid="system-error">
      {query.data ? (
        <ErrorDetail group={query.data} />
      ) : (
        <>
          <PageHeader title={t(`${e}.title`)} breadcrumbs={[{ label: t(`${e}.detail.back`), to: paths.admin.systemErrors }]} />
          <QueryStates skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.systemErrors} />
        </>
      )}
    </div>
  )
}

const ACTIONS: { status: ErrorStatus; key: 'resolve' | 'ignore' | 'reopen'; icon: typeof CheckCircle2 }[] = [
  { status: 'resolved', key: 'resolve', icon: CheckCircle2 },
  { status: 'ignored', key: 'ignore', icon: EyeOff },
  { status: 'open', key: 'reopen', icon: RotateCcw },
]

function ErrorDetail({ group }: { group: ErrorGroupDetail }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const toast = useToast()
  const [action, setAction] = useState<(typeof ACTIONS)[number] | null>(null)
  const [note, setNote] = useState('')
  const change = useControlWrite((vars: { status: ErrorStatus; note?: string }) => ({ path: `/admin/system/errors/${group.uuid}/status`, method: 'POST', body: vars }))
  const e = 'adminSystem.errors'
  const d = `${e}.detail`
  const date = (iso: string | null) => formatDateTime(iso, i18n.resolvedLanguage)
  const failure = formError(change.error, t('auth.genericError'), t('auth.networkError'))

  const close = () => {
    setAction(null)
    setNote('')
    change.reset()
  }
  const confirm = () => {
    if (!action) return
    change.mutate(
      { status: action.status, ...(note.trim() ? { note: note.trim() } : {}) },
      {
        onSuccess: ({ message }) => {
          close()
          toast.show({ title: message ?? t('adminSystem.common.saved'), tone: 'success' })
        },
      },
    )
  }

  const facts: [string, string][] = [
    [t(`${d}.exception`), group.exception_class ?? '—'],
    [t(`${d}.location`), group.file ? `${group.file}${group.line ? `:${group.line}` : ''}` : '—'],
    [t(`${d}.route`), [group.method, group.route_name].filter(Boolean).join(' ') || '—'],
    [t(`${d}.httpStatus`), group.status_code ? String(group.status_code) : '—'],
    [t(`${d}.release`), group.release ?? '—'],
    [t(`${d}.firstSeen`), date(group.first_seen_at)],
    [t(`${d}.lastSeen`), date(group.last_seen_at)],
    [t(`${d}.count`), String(group.count)],
    [t(`${d}.count24h`), String(group.occurrences_24h)],
  ]

  const columns: TableColumn<ErrorOccurrence>[] = [
    { key: 'when', header: t(`${d}.when`), cell: (row) => date(row.occurred_at) },
    { key: 'route', header: t(`${d}.route`), cell: (row) => <span className="break-all">{[row.method, row.route_name].filter(Boolean).join(' ') || '—'}</span> },
    { key: 'role', header: t(`${d}.role`), hideBelow: 'sm', cell: (row) => row.role ?? '—' },
    { key: 'platform', header: t(`${d}.platform`), hideBelow: 'md', cell: (row) => row.platform ?? '—' },
    { key: 'version', header: t(`${d}.version`), hideBelow: 'lg', cell: (row) => row.app_version ?? '—' },
  ]

  return (
    <>
      <PageHeader
        title={t(`${e}.sources.${group.source}`) + ': ' + (group.exception_class ?? t(`${e}.title`))}
        breadcrumbs={[{ label: t(`${d}.back`), to: paths.admin.systemErrors }]}
        meta={
          <>
            <Badge tone={ERROR_STATUS_TONES[group.status]} data-testid="error-status">
              {t(`${e}.statuses.${group.status}`)}
            </Badge>
            {group.regressed_at ? <span>{t(`${e}.regressed`, { date: date(group.regressed_at) })}</span> : null}
          </>
        }
        actions={
          can('system.edit')
            ? ACTIONS.filter((item) => item.status !== group.status).map((item) => (
                <Button key={item.key} variant={item.key === 'resolve' ? 'primary' : 'secondary'} icon={item.icon} onClick={() => setAction(item)}>
                  {t(`${e}.actions.${item.key}`)}
                </Button>
              ))
            : undefined
        }
      />
      <Card>
        <CardHeader title={t(`${e}.columns.message`)} />
        <CardBody>
          {/* Plain text only: the server cleaned it, the page never renders it as markup. */}
          <p className="text-sm break-words whitespace-pre-wrap text-foreground" data-testid="error-message">
            {group.message}
          </p>
          {group.status_changed_at ? (
            <p className="mt-3 text-xs text-muted">
              {group.status_changed_by
                ? t(`${d}.statusChanged`, { date: date(group.status_changed_at), name: group.status_changed_by.name })
                : t(`${d}.statusChangedNoName`, { date: date(group.status_changed_at) })}
              {group.status_note ? ` · ${t(`${d}.note`, { note: group.status_note })}` : null}
            </p>
          ) : null}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title={t(`${d}.facts`)} />
        <CardBody>
          <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3">
            {facts.map(([label, value]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-muted">{label}</dt>
                <dd className="text-sm break-all text-foreground">{value}</dd>
              </div>
            ))}
          </dl>
        </CardBody>
      </Card>
      <section aria-labelledby="occurrences-heading" className="flex flex-col gap-3">
        <h2 id="occurrences-heading" className="text-lg font-semibold text-foreground">
          {t(`${d}.occurrences`)}
        </h2>
        <Table<ErrorOccurrence>
          caption={t(`${d}.occurrencesCaption`)}
          columns={columns}
          rows={group.occurrences}
          rowKey={(row) => `${row.occurred_at}-${row.route_name}-${row.role}-${group.occurrences.indexOf(row)}`}
          empty={{ title: t(`${d}.occurrencesEmpty`) }}
        />
      </section>
      <ConfirmDialog
        open={action !== null}
        title={action ? t(`${e}.actions.${action.key}`) : ''}
        description={action ? t(`${e}.actions.${action.key}Help`) : undefined}
        confirmLabel={action ? t(`${e}.actions.${action.key}`) : ''}
        loading={change.isPending}
        onConfirm={confirm}
        onCancel={close}
      >
        <div className="flex flex-col gap-3">
          {failure ? (
            <Alert tone="danger" role="alert">
              {failure}
            </Alert>
          ) : null}
          <Textarea label={t(`${e}.actions.noteLabel`)} hint={t(`${e}.actions.noteHint`)} value={note} rows={2} maxLength={500} onChange={(event) => setNote(event.target.value)} />
        </div>
      </ConfirmDialog>
    </>
  )
}
