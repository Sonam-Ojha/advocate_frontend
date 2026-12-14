import { Check, CheckCheck, Download, FileText, Lock, ShieldCheck, Trash2, Undo2, Upload, X } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { Alert, Button, Card, CardBody, CardHeader, IconButton, PageHeader, Textarea } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { useDocumentsConfig } from '@/features/documents/queries'
import { formatBytes } from '@/features/finance/format'
import { AdvocateSummary, ReferralStatusBadge } from '@/features/network/components'
import { useReferral, useReferralActions } from '@/features/network/queries'
import type { ReferralDetail } from '@/features/network/types'
import { ConfirmAction, DetailList, QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { paths } from '@/routes/paths'

/** Advocate: one referral — what was shared, the client's consent, the documents and the audit trail. */
export function ReferralDetailPage() {
  const { t } = useTranslation()
  const { uuid = '' } = useParams()
  const query = useReferral(uuid)

  return (
    <div className="flex flex-col gap-6" data-testid="referral-detail">
      <PageHeader
        breadcrumbs={[
          { label: t('network.title'), to: paths.advocate.network() },
          { label: t('referrals.title'), to: paths.advocate.referrals(query.data?.direction === 'sent' ? 'sent' : undefined) },
        ]}
        title={query.data?.title ?? t('referrals.detail.title')}
        description={query.data?.reference}
      />
      {!query.data ? <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} skeleton="detail" /> : <Detail referral={query.data} />}
    </div>
  )
}

function Detail({ referral }: { referral: ReferralDetail }) {
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage
  const actions = useReferralActions(referral.uuid)
  const documents = useDocumentsConfig()
  const fileInput = useRef<HTMLInputElement>(null)
  const [note, setNote] = useState('')
  const [done, setDone] = useState<string | null>(null)
  const received = referral.direction === 'received'
  const failure =
    requestError(actions.accept.error, t) ??
    requestError(actions.reject.error, t) ??
    requestError(actions.withdraw.error, t) ??
    requestError(actions.complete.error, t) ??
    requestError(actions.removeFile.error, t) ??
    requestError(actions.download.error, t)
  const fileError = fieldErrors(actions.addFile.error).file ?? requestError(actions.addFile.error, t)
  const options = { onSuccess: (result: { message?: string | null }) => setDone(result.message ?? null) }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="flex flex-col gap-6 xl:col-span-2">
        {failure ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : done ? (
          <Alert tone="success" role="status">
            {done}
          </Alert>
        ) : null}

        <Card>
          <CardHeader title={t('referrals.detail.matter')} action={<ReferralStatusBadge status={referral.status} />} />
          <CardBody className="flex flex-col gap-5">
            <DetailList
              items={[
                { label: t('referrals.form.caseType'), value: t(`practice.category.${referral.case_type}`) },
                { label: t('referrals.form.caseReference'), value: referral.case_reference },
                { label: t('referrals.form.court'), value: referral.court },
                { label: t('referrals.detail.sentOn'), value: referral.created_at ? formatDateTime(referral.created_at, language) : null },
                { label: t('referrals.detail.answeredOn'), value: referral.responded_at ? formatDateTime(referral.responded_at, language) : null },
                {
                  label: t('referrals.detail.linkedCase'),
                  value: referral.linked_case ? (
                    <Link to={paths.advocate.case(referral.linked_case.uuid)} className="font-medium text-primary hover:underline">
                      {referral.linked_case.title}
                    </Link>
                  ) : null,
                },
                { label: t('referrals.form.description'), value: <span className="whitespace-pre-line">{referral.description}</span>, wide: true },
                { label: t('referrals.detail.responseNote'), value: referral.response_note, wide: true },
              ]}
            />
            <div className="flex items-start gap-3 rounded-control bg-success-soft p-3 text-sm" data-testid="referral-consent">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-success-strong" aria-hidden />
              <p className="text-foreground">
                {t(received ? 'referrals.detail.consentReceived' : 'referrals.detail.consentSent', {
                  date: referral.consent.confirmed_at ? formatDateTime(referral.consent.confirmed_at, language) : '—',
                })}
                {referral.consent.note ? <span className="mt-1 block text-muted">{referral.consent.note}</span> : null}
              </p>
            </div>
          </CardBody>
        </Card>

        <Card data-testid="referral-files">
          <CardHeader
            title={t('referrals.detail.documents')}
            description={t('referrals.detail.documentsHint')}
            action={
              referral.can.manage_files ? (
                <>
                  <input
                    ref={fileInput}
                    type="file"
                    className="sr-only"
                    aria-label={t('referrals.detail.addDocument')}
                    accept={documents.allowed_extensions.map((extension) => `.${extension}`).join(',')}
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      if (file) actions.addFile.mutate(file)
                      event.target.value = ''
                    }}
                  />
                  <Button variant="secondary" size="sm" icon={Upload} loading={actions.addFile.isPending} onClick={() => fileInput.current?.click()}>
                    {t('referrals.detail.addDocument')}
                  </Button>
                </>
              ) : undefined
            }
          />
          <CardBody className="flex flex-col gap-3">
            {fileError ? (
              <Alert tone="danger" role="alert">
                {fileError}
              </Alert>
            ) : null}
            {referral.files === null ? (
              <p className="flex items-start gap-2 text-sm text-muted" data-testid="files-locked">
                <Lock size={16} className="mt-0.5 shrink-0" aria-hidden />
                {referral.files_count === 0 ? t('referrals.detail.noDocuments') : t('referrals.detail.filesLocked', { count: referral.files_count })}
              </p>
            ) : referral.files.length === 0 ? (
              <p className="text-sm text-muted">{t('referrals.detail.noDocuments')}</p>
            ) : (
              <ul className="divide-y divide-border">
                {referral.files.map((file) => (
                  <li key={file.uuid} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5">
                    <FileText size={18} className="shrink-0 text-muted" aria-hidden />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-foreground">
                        {file.title}.{file.extension}
                      </span>
                      <span className="block text-xs text-muted">
                        {[formatBytes(file.size_bytes), file.from_case ? t('referrals.detail.fromCase') : t('referrals.detail.uploaded')].join(' · ')}
                      </span>
                    </span>
                    {referral.can.open_files ? (
                      <Button variant="ghost" size="sm" icon={Download} onClick={() => actions.download.mutate(file)}>
                        {t('referrals.detail.download')}
                      </Button>
                    ) : null}
                    {referral.can.manage_files ? (
                      <IconButton icon={Trash2} label={t('referrals.detail.removeDocument', { name: file.title })} onClick={() => actions.removeFile.mutate(file.uuid)} />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-xs text-muted">{t('referrals.detail.copiesNote')}</p>
          </CardBody>
        </Card>

        <Card data-testid="referral-events">
          <CardHeader title={t('referrals.detail.history')} description={t('referrals.detail.historyHint')} />
          <CardBody>
            <ol className="flex flex-col gap-3">
              {referral.events.map((event, index) => (
                <li key={index} className="flex flex-wrap items-baseline justify-between gap-x-4 text-sm">
                  <span className="text-foreground">
                    {t(`referrals.events.${event.type}`, { name: event.by_me ? t('referrals.events.you') : event.actor ? t('referrals.events.by', { name: event.actor }) : t('referrals.events.someone') })}
                  </span>
                  <span className="text-xs text-muted">{event.at ? formatDateTime(event.at, language) : ''}</span>
                </li>
              ))}
            </ol>
          </CardBody>
        </Card>
      </div>

      <div className="flex flex-col gap-6">
        <Card>
          <CardHeader title={t(received ? 'referrals.detail.from' : 'referrals.detail.to')} />
          <CardBody>
            <AdvocateSummary advocate={received ? referral.from : referral.to} />
          </CardBody>
        </Card>

        {referral.can.respond || referral.can.withdraw || referral.can.complete ? (
          <Card data-testid="referral-actions">
            <CardHeader title={t('referrals.detail.actions')} />
            <CardBody className="flex flex-col gap-3">
              {referral.can.respond ? (
                <>
                  <p className="text-sm text-muted">{t('referrals.detail.respondHint')}</p>
                  <Textarea label={t('referrals.detail.noteLabel')} hint={t('referrals.detail.noteHint')} rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
                  <div className="flex flex-wrap gap-2">
                    <Button icon={Check} loading={actions.accept.isPending} onClick={() => actions.accept.mutate(note.trim() || null, options)}>
                      {t('referrals.detail.accept')}
                    </Button>
                    <Button variant="secondary" icon={X} loading={actions.reject.isPending} onClick={() => actions.reject.mutate(note.trim() || null, options)}>
                      {t('referrals.detail.decline')}
                    </Button>
                  </div>
                </>
              ) : null}
              {referral.can.withdraw ? (
                <ConfirmAction
                  label={t('referrals.detail.withdraw')}
                  question={t('referrals.detail.withdrawQuestion')}
                  confirmLabel={t('referrals.detail.withdraw')}
                  icon={Undo2}
                  variant="danger"
                  pending={actions.withdraw.isPending}
                  onConfirm={() => actions.withdraw.mutate(undefined, options)}
                />
              ) : null}
              {referral.can.complete ? (
                <ConfirmAction
                  label={t('referrals.detail.complete')}
                  question={t('referrals.detail.completeQuestion')}
                  confirmLabel={t('referrals.detail.complete')}
                  icon={CheckCheck}
                  pending={actions.complete.isPending}
                  onConfirm={() => actions.complete.mutate(undefined, options)}
                />
              ) : null}
              {received && referral.status === 'accepted' ? <p className="text-xs text-muted">{t('referrals.detail.acceptedHint')}</p> : null}
            </CardBody>
          </Card>
        ) : null}
      </div>
    </div>
  )
}
