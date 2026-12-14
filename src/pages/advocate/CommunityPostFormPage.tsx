import { Paperclip, Send, ShieldAlert } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { Alert, Breadcrumbs, Button, ButtonLink, Card, CardBody, Checkbox, EmptyState, ErrorState, FormActions, Input, PageHeader, SegmentedControl, Select, SkeletonCard, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { PickedFiles } from '@/features/chat/Attachments'
import { errorText } from '@/features/chat/format'
import { useCommunityOverview, useCreatePost, usePost, useUpdatePost } from '@/features/community/queries'
import { POST_KINDS, type CommunityOverview, type CommunityPost, type PostKind } from '@/features/community/types'
import { ApiError } from '@/lib/api/client'
import { paths } from '@/routes/paths'

const IMAGE_AND_DOCUMENT_TYPES = ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'doc', 'docx', 'xls', 'xlsx', 'txt']

/** New community post or an edit of one's own post. */
export function CommunityPostFormPage() {
  const { uuid = '' } = useParams()
  const { t } = useTranslation()
  const overview = useCommunityOverview()
  const existing = usePost(uuid)
  const editing = uuid !== ''

  const crumbs = [
    { label: t('community.title'), to: paths.advocate.community() },
    ...(editing && existing.data ? [{ label: existing.data.title, to: paths.advocate.communityPost(uuid) }] : []),
  ]
  if (!overview.data || (editing && !existing.data)) {
    return (
      <div className="flex flex-col gap-6">
        <Breadcrumbs items={crumbs} />
        {overview.isError || existing.isError ? (
          <ErrorState
            title={t('chat.errors.load')}
            onRetry={() => {
              void overview.refetch()
              if (editing) void existing.refetch()
            }}
          />
        ) : (
          <SkeletonCard label={t('chat.loading')} lines={6} />
        )}
      </div>
    )
  }
  if (editing && existing.data && !existing.data.mine)
    return (
      <div className="flex flex-col gap-6">
        <Breadcrumbs items={crumbs} />
        <Card>
          <EmptyState icon={ShieldAlert} tone="neutral" title={t('community.notFound')} />
        </Card>
      </div>
    )
  return (
    <div className="flex flex-col gap-6">
      <PageHeader breadcrumbs={crumbs} title={editing ? t('community.form.editTitle') : t('community.form.newTitle')} description={t('community.form.description')} />
      <PostForm overview={overview.data} post={existing.data ?? null} />
    </div>
  )
}

function PostForm({ overview, post }: { overview: CommunityOverview; post: CommunityPost | null }) {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const toast = useToast()
  const create = useCreatePost()
  const update = useUpdatePost(post?.uuid ?? '')
  const mutation = post ? update : create
  const [category, setCategory] = useState(post?.category.slug ?? overview.categories[0]?.slug ?? '')
  const [kind, setKind] = useState<PostKind>(post?.kind ?? 'discussion')
  const [title, setTitle] = useState(post?.title ?? '')
  const [body, setBody] = useState(post?.body ?? '')
  const [files, setFiles] = useState<File[]>([])
  const [confirmed, setConfirmed] = useState(false)
  const [confirmMissing, setConfirmMissing] = useState(false)
  const [fileProblem, setFileProblem] = useState<string | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const errors = fieldErrors(mutation.error)
  // The confidentiality guard (CNR, phone, email) refuses with 422 community_confidential: shown on the text.
  const confidential = mutation.error instanceof ApiError && mutation.error.code === 'community_confidential' ? mutation.error.message : null
  const generalError = confidential ? null : errorText(mutation.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!confirmed) {
      setConfirmMissing(true)
      return
    }
    const input = { category, kind, title: title.trim(), body: body.trim(), no_client_details: true }
    const done = (saved: CommunityPost) => {
      toast.show({ title: post ? t('ui.feedback.saved') : t('ui.feedback.created'), tone: 'success' })
      void navigate(paths.advocate.communityPost(saved.uuid))
    }
    if (post) update.mutate(input, { onSuccess: done })
    else create.mutate({ ...input, files }, { onSuccess: done })
  }

  const pick = (list: FileList | null) => {
    if (!list) return
    const next = [...files, ...Array.from(list)]
    const wrong = next.find((file) => !IMAGE_AND_DOCUMENT_TYPES.includes(file.name.split('.').pop()?.toLowerCase() ?? ''))
    if (wrong) {
      setFileProblem(t('chat.composer.fileType', { name: wrong.name }))
      return
    }
    if (next.length > overview.limits.max_files) {
      setFileProblem(t('chat.composer.tooManyFiles', { count: overview.limits.max_files }))
      return
    }
    setFileProblem(null)
    setFiles(next)
  }

  return (
    <form onSubmit={submit} className="grid grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]" noValidate>
      <Card>
        <CardBody className="flex flex-col gap-4">
          {generalError ? (
            <Alert tone="danger" role="alert">
              {generalError}
            </Alert>
          ) : null}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select label={t('community.form.category')} value={category} onChange={(event) => setCategory(event.target.value)} error={errors.category}>
              {overview.categories.map((item) => (
                <option key={item.uuid} value={item.slug}>
                  {item.name}
                </option>
              ))}
            </Select>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-medium text-foreground">{t('community.form.kind')}</span>
              <SegmentedControl label={t('community.form.kind')} value={kind} onChange={setKind} options={POST_KINDS.map((value) => ({ value, label: t(`community.kinds.${value}`) }))} />
            </div>
          </div>
          <Input
            label={t('community.form.title')}
            required
            minLength={5}
            maxLength={overview.limits.max_title}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            error={errors.title}
          />
          <Textarea
            label={t('community.form.body')}
            hint={t('community.form.bodyHint')}
            required
            rows={10}
            maxLength={overview.limits.max_body}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            error={confidential ?? errors.body}
          />
          {!post ? (
            <div className="flex flex-col gap-2">
              <input
                ref={fileInput}
                type="file"
                multiple
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                accept={IMAGE_AND_DOCUMENT_TYPES.map((type) => `.${type}`).join(',')}
                onChange={(event) => {
                  pick(event.target.files)
                  event.target.value = ''
                }}
              />
              <div>
                <Button variant="secondary" size="sm" icon={Paperclip} onClick={() => fileInput.current?.click()} disabled={files.length >= overview.limits.max_files}>
                  {t('community.form.attach', { count: overview.limits.max_files })}
                </Button>
              </div>
              <PickedFiles files={files} onRemove={(index) => setFiles((list) => list.filter((_, i) => i !== index))} />
              {fileProblem || errors.files || errors['files.0'] ? (
                <p role="alert" className="text-xs font-medium text-danger-strong">
                  {fileProblem ?? errors.files ?? errors['files.0']}
                </p>
              ) : null}
            </div>
          ) : null}
          <div className="flex flex-col gap-1 rounded-control border border-border bg-surface-muted p-3">
            <Checkbox
              label={t('community.form.noClientDetails')}
              checked={confirmed}
              required
              aria-invalid={confirmMissing && !confirmed ? true : undefined}
              onChange={(event) => {
                setConfirmed(event.target.checked)
                setConfirmMissing(false)
              }}
            />
            {(confirmMissing && !confirmed) || errors.no_client_details ? (
              <p role="alert" className="text-xs font-medium text-danger-strong">
                {errors.no_client_details ?? t('community.form.confirmRequired')}
              </p>
            ) : null}
          </div>
        </CardBody>
      </Card>
      <aside>
        <Alert tone="warning" title={t('community.guidelines.title')} className="flex-col">
          <p className="mb-2 font-medium text-foreground">{t('community.form.guidelinesNotice')}</p>
          <p className="max-h-80 overflow-y-auto break-words whitespace-pre-line">{overview.guidelines.text || t('community.guidelines.none')}</p>
        </Alert>
      </aside>
      <FormActions sticky className="xl:col-span-2">
        <ButtonLink to={post ? paths.advocate.communityPost(post.uuid) : paths.advocate.community()} variant="secondary">
          {t('chat.cancel')}
        </ButtonLink>
        <Button type="submit" icon={Send} loading={mutation.isPending}>
          {post ? t('community.form.save') : t('community.form.publish')}
        </Button>
      </FormActions>
    </form>
  )
}
