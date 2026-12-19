import { BadgeCheck, FilePlus2, Send, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, Card, CardBody, CardHeader, ConfirmDialog, FileUpload, filesAreValid, Input, Select, SkeletonRows, Textarea, useToast } from '@/components/ui'
import { RequestStatusBadge, VerificationBadge } from '@/features/admin/people/components'
import type { MyVerificationState, VerificationRequest } from '@/features/admin/people/types'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { formatDate, todayIso } from '@/features/practice/format'
import { useUploadLimitMb } from '@/features/system/uploads'
import { VerificationDocumentList } from './FileViewer'
import { useDocumentKindLabel } from './format'
import { useMyVerification, useVerificationWrite, type VerificationDocumentInput } from './queries'

const ownDocumentPath = (uuid: string) => `/account/verification/documents/${uuid}`
const fileKey = (file: File) => `${file.name}:${file.size}`

/**
 * Phase 16 (advocates): enrollment verification. The platform team checks the details and documents by hand against the
 * Bar Council roll — there is no automatic check. Shows the status, the current request (with the reviewer's question
 * or decision), lets the advocate apply, add documents when asked, cancel, and open their own files.
 */
export function VerificationCard() {
  const { t } = useTranslation()
  const query = useMyVerification()
  // Phase 19 (D6): the verification file limit set in the console wins over the one in the payload (the server still decides).
  const fileMb = useUploadLimitMb('verification', query.data?.limits.max_file_mb ?? 10)
  const state = query.data && query.data.limits.max_file_mb !== fileMb ? { ...query.data, limits: { ...query.data.limits, max_file_mb: fileMb } } : query.data

  return (
    <Card role="region" aria-labelledby="verification-card-heading" data-testid="verification-card">
      <CardHeader id="verification-card-heading" title={t('peopleAccount.verification.title')} />
      <CardBody className="flex flex-col gap-4">
        <p className="text-sm text-muted">{t('peopleAccount.verification.manualNote')}</p>
        {query.isPending ? (
          <SkeletonRows rows={2} avatar={false} label={t('ui.loading')} />
        ) : query.isError || !state ? (
          <Alert tone="danger">
            {formError(query.error, t('auth.genericError'), t('auth.networkError'))}{' '}
            <button type="button" className="font-medium text-primary hover:underline" onClick={() => void query.refetch()}>
              {t('peopleAccount.retry')}
            </button>
          </Alert>
        ) : (
          <VerificationBody state={state} />
        )}
      </CardBody>
    </Card>
  )
}

function VerificationBody({ state }: { state: MyVerificationState }) {
  const { t, i18n } = useTranslation()
  const [applying, setApplying] = useState(false)
  const current = state.current
  const open = current !== null && (current.status === 'submitted' || current.status === 'needs_info')
  const earlier = state.history.filter((item) => item.uuid !== current?.uuid)

  return (
    <>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-medium text-foreground">{t('peopleAccount.verification.status')}:</span>
        <VerificationBadge status={state.status} />
      </p>
      {state.status === 'verified' ? (
        <Alert tone="success" title={t('peopleAccount.verification.verifiedTitle')}>
          {t('peopleAccount.verification.verifiedHelp')}
        </Alert>
      ) : null}

      {current ? <CurrentRequest request={current} open={open} limits={state} /> : null}

      {state.can_submit && !applying ? (
        <Button icon={BadgeCheck} className="self-start" onClick={() => setApplying(true)}>
          {t(current ? 'peopleAccount.verification.applyAgain' : 'peopleAccount.verification.apply')}
        </Button>
      ) : null}
      {state.can_submit && applying ? <SubmitForm state={state} onClose={() => setApplying(false)} /> : null}

      {earlier.length > 0 ? (
        <div className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-foreground">{t('peopleAccount.verification.history')}</h3>
          <ul className="flex flex-col divide-y divide-border" data-testid="my-verification-history">
            {earlier.map((item) => (
              <li key={item.uuid} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <div className="min-w-0 basis-full sm:flex-1">
                  <p className="text-foreground">{item.enrollment_number ?? '—'}</p>
                  <p className="text-xs text-muted">{t('peopleAccount.verification.submittedOn', { date: formatDateTime(item.submitted_at, i18n.resolvedLanguage) })}</p>
                  {item.decision_reason ? <p className="text-xs break-words text-muted-strong">{item.decision_reason}</p> : null}
                </div>
                <RequestStatusBadge status={item.status} />
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  )
}

function CurrentRequest({ request, open, limits }: { request: VerificationRequest; open: boolean; limits: MyVerificationState }) {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [adding, setAdding] = useState(false)
  const cancel = useVerificationWrite()
  const language = i18n.resolvedLanguage

  return (
    <div className="flex flex-col gap-3 rounded-card border border-border p-3" data-testid="my-verification-request">
      <div className="flex flex-wrap items-center gap-2">
        <p className="min-w-0 basis-full text-sm font-medium text-foreground sm:flex-1">{t('peopleAccount.verification.current')}</p>
        <RequestStatusBadge status={request.status} />
      </div>
      <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[minmax(0,11rem)_minmax(0,1fr)]">
        {(
          [
            [t('peopleAccount.verification.barCouncil'), request.bar_council],
            [t('peopleAccount.verification.enrollmentNumber'), request.enrollment_number],
            [t('peopleAccount.verification.enrollmentDate'), request.enrollment_date ? formatDate(request.enrollment_date, language) : null],
            [t('peopleAccount.verification.nameOnRoll'), request.name_on_roll],
            [t('peopleAccount.verification.submitted'), formatDateTime(request.submitted_at, language)],
          ] as [string, string | null][]
        )
          .filter(([, value]) => value)
          .map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="font-medium text-muted-strong">{label}</dt>
              <dd className="break-words text-foreground">{value}</dd>
            </div>
          ))}
      </dl>
      {request.status === 'needs_info' && request.info_request ? (
        <Alert tone="warning" title={t('peopleAccount.verification.infoRequested')}>
          <span className="break-words whitespace-pre-line">{request.info_request}</span>
        </Alert>
      ) : null}
      {request.status === 'rejected' && request.decision_reason ? (
        <Alert tone="danger" title={t('peopleAccount.verification.rejected')}>
          <span className="break-words">{request.decision_reason}</span>
        </Alert>
      ) : null}
      {request.status === 'submitted' ? <p className="text-xs text-muted">{t('peopleAccount.verification.underReview')}</p> : null}
      {request.reverification ? (
        <Alert tone="warning" title={t('peopleAccount.verification.reverificationTitle')}>
          <span className="break-words">{request.reverification.reason}</span>
        </Alert>
      ) : null}
      {request.documents ? <VerificationDocumentList documents={request.documents} pathOf={(document) => ownDocumentPath(document.uuid)} /> : null}

      {open ? (
        <div className="flex flex-wrap gap-2">
          {request.status === 'needs_info' && !adding ? (
            <Button variant="primary" size="sm" icon={FilePlus2} onClick={() => setAdding(true)}>
              {t('peopleAccount.verification.addDocuments')}
            </Button>
          ) : null}
          <Button variant="ghost" size="sm" icon={X} onClick={() => setConfirmCancel(true)}>
            {t('peopleAccount.verification.cancel')}
          </Button>
        </div>
      ) : null}
      {adding ? <AddDocumentsForm state={limits} existing={request.documents?.length ?? 0} onClose={() => setAdding(false)} /> : null}

      <ConfirmDialog
        open={confirmCancel}
        title={t('peopleAccount.verification.cancelTitle')}
        description={t('peopleAccount.verification.cancelHelp')}
        confirmLabel={t('peopleAccount.verification.cancel')}
        cancelLabel={t('peopleAccount.keep')}
        tone="danger"
        loading={cancel.isPending}
        onCancel={() => setConfirmCancel(false)}
        onConfirm={() =>
          cancel.mutate(
            { kind: 'cancel' },
            {
              onSuccess: (result) => {
                setConfirmCancel(false)
                toast.show({ title: result.message ?? t('account.saved'), tone: 'success' })
              },
              onError: (error) => {
                setConfirmCancel(false)
                toast.show({ title: formError(error, t('auth.genericError'), t('auth.networkError')) ?? '', tone: 'danger' })
              },
            },
          )
        }
      />
    </div>
  )
}

/** Files plus the kind of each one (`documents[i][kind]`). */
function DocumentPicker({ state, files, kinds, onFiles, onKind, max }: { state: MyVerificationState; files: File[]; kinds: Record<string, string>; onFiles: (files: File[]) => void; onKind: (key: string, kind: string) => void; max: number }) {
  const { t } = useTranslation()
  const kindLabel = useDocumentKindLabel()
  return (
    <div className="flex flex-col gap-3">
      <FileUpload
        label={t('peopleAccount.verification.chooseFiles')}
        files={files}
        onChange={onFiles}
        allowed={state.limits.types}
        maxMb={state.limits.max_file_mb}
        hint={t('peopleAccount.verification.filesHint', { max, mb: state.limits.max_file_mb, types: state.limits.types.map((type) => type.toUpperCase()).join(', ') })}
      />
      {files.map((file) => (
        <Select key={fileKey(file)} label={t('peopleAccount.verification.kindOf', { name: file.name })} value={kinds[fileKey(file)] ?? state.document_kinds[0]} onChange={(e) => onKind(fileKey(file), e.target.value)}>
          {state.document_kinds.map((kind) => (
            <option key={kind} value={kind}>
              {kindLabel(kind)}
            </option>
          ))}
        </Select>
      ))}
      {files.length > max ? (
        <Alert tone="danger" role="alert">
          {t('peopleAccount.verification.tooMany', { max })}
        </Alert>
      ) : null}
    </div>
  )
}

function useDocumentInputs(state: MyVerificationState) {
  const [files, setFiles] = useState<File[]>([])
  const [kinds, setKinds] = useState<Record<string, string>>({})
  const inputs: VerificationDocumentInput[] = files.map((file) => ({ file, kind: kinds[fileKey(file)] ?? state.document_kinds[0] }))
  return { files, setFiles, kinds, setKind: (key: string, kind: string) => setKinds((current) => ({ ...current, [key]: kind })), inputs }
}

/** First server error about the documents (`documents`, `documents.0.file`, …). */
function documentsError(errors: Record<string, string>): string | undefined {
  const key = Object.keys(errors).find((name) => name === 'documents' || name.startsWith('documents.'))
  return key ? errors[key] : undefined
}

function SubmitForm({ state, onClose }: { state: MyVerificationState; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [barCouncil, setBarCouncil] = useState(state.profile.bar_council ?? '')
  const [enrollment, setEnrollment] = useState(state.profile.enrollment_number ?? '')
  const [enrollmentDate, setEnrollmentDate] = useState('')
  const [nameOnRoll, setNameOnRoll] = useState('')
  const [note, setNote] = useState('')
  const documents = useDocumentInputs(state)
  const write = useVerificationWrite()
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const max = state.limits.max_documents
  const filesOk = documents.files.length > 0 && documents.files.length <= max && filesAreValid(documents.files, { allowed: state.limits.types, maxMb: state.limits.max_file_mb }, t)
  const ready = barCouncil.trim().length >= 2 && enrollment.trim().length >= 2 && nameOnRoll.trim().length >= 2 && filesOk

  const submit = (event: FormEvent) => {
    event.preventDefault()
    write.mutate(
      { kind: 'submit', data: { bar_council: barCouncil, enrollment_number: enrollment, enrollment_date: enrollmentDate, name_on_roll: nameOnRoll, note, documents: documents.inputs } },
      {
        onSuccess: (result) => {
          toast.show({ title: result.message ?? t('account.saved'), tone: 'success' })
          onClose()
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4 rounded-card border border-border p-3" noValidate data-testid="verification-form">
      {failure && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      <Input label={t('peopleAccount.verification.barCouncil')} value={barCouncil} onChange={(e) => setBarCouncil(e.target.value)} maxLength={120} error={errors.bar_council} required />
      <Input label={t('peopleAccount.verification.enrollmentNumber')} value={enrollment} onChange={(e) => setEnrollment(e.target.value)} maxLength={50} error={errors.enrollment_number} required />
      <Input label={t('peopleAccount.verification.enrollmentDate')} type="date" max={todayIso()} value={enrollmentDate} onChange={(e) => setEnrollmentDate(e.target.value)} error={errors.enrollment_date} />
      <Input
        label={t('peopleAccount.verification.nameOnRoll')}
        hint={t('peopleAccount.verification.nameOnRollHint')}
        value={nameOnRoll}
        onChange={(e) => setNameOnRoll(e.target.value)}
        maxLength={150}
        error={errors.name_on_roll}
        required
      />
      <DocumentPicker state={state} files={documents.files} kinds={documents.kinds} onFiles={documents.setFiles} onKind={documents.setKind} max={max} />
      {documentsError(errors) ? (
        <Alert tone="danger" role="alert">
          {documentsError(errors)}
        </Alert>
      ) : null}
      <Textarea label={t('peopleAccount.verification.note')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} error={errors.note} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          {t('ui.cancel')}
        </Button>
        <Button type="submit" icon={Send} loading={write.isPending} disabled={!ready}>
          {t('peopleAccount.verification.send')}
        </Button>
      </div>
    </form>
  )
}

function AddDocumentsForm({ state, existing, onClose }: { state: MyVerificationState; existing: number; onClose: () => void }) {
  const { t } = useTranslation()
  const toast = useToast()
  const [note, setNote] = useState('')
  const documents = useDocumentInputs(state)
  const write = useVerificationWrite()
  const errors = fieldErrors(write.error)
  const failure = formError(write.error, t('auth.genericError'), t('auth.networkError'))
  const max = Math.max(0, state.limits.max_documents - existing)
  const ready = documents.files.length > 0 && documents.files.length <= max && filesAreValid(documents.files, { allowed: state.limits.types, maxMb: state.limits.max_file_mb }, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    write.mutate(
      { kind: 'documents', note, documents: documents.inputs },
      {
        onSuccess: (result) => {
          toast.show({ title: result.message ?? t('account.saved'), tone: 'success' })
          onClose()
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" noValidate data-testid="verification-add-form">
      {failure && Object.keys(errors).length === 0 ? (
        <Alert tone="danger" role="alert">
          {failure}
        </Alert>
      ) : null}
      {max === 0 ? <Badge tone="warning">{t('peopleAccount.verification.tooMany', { max: state.limits.max_documents })}</Badge> : null}
      <DocumentPicker state={state} files={documents.files} kinds={documents.kinds} onFiles={documents.setFiles} onKind={documents.setKind} max={max} />
      {documentsError(errors) ? (
        <Alert tone="danger" role="alert">
          {documentsError(errors)}
        </Alert>
      ) : null}
      <Textarea label={t('peopleAccount.verification.replyNote')} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={2} error={errors.note} />
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>
          {t('ui.cancel')}
        </Button>
        <Button type="submit" icon={Send} loading={write.isPending} disabled={!ready}>
          {t('peopleAccount.verification.sendDocuments')}
        </Button>
      </div>
    </form>
  )
}
