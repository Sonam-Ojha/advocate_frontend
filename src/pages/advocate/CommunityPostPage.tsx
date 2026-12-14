import { ArrowLeft, CircleCheck, Flag, Heart, MessageCircle, Pencil, Reply, Trash2, UserCheck, UserPlus } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import { Alert, Badge, Breadcrumbs, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, SkeletonCard, SkeletonRows, Textarea, useToast } from '@/components/ui'
import { fieldErrors } from '@/features/auth/formErrors'
import { ReportDialog } from '@/features/chat/Dialogs'
import { errorText } from '@/features/chat/format'
import { AuthorLine, KindBadge, PostFiles, PostStats } from '@/features/community/components'
import { useAddComment, useCommentActions, useComments, useCommunityAdvocate, useCommunityOverview, useDeletePost, useFollow, usePost } from '@/features/community/queries'
import type { CommunityComment, CommunityPost } from '@/features/community/types'
import { ConfirmAction } from '@/features/practice/components'
import type { ReportSubject } from '@/features/chat/types'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'

/** One community post with its files, comments (one level of replies), accepted answer and actions. */
export function CommunityPostPage() {
  const { uuid = '' } = useParams()
  const { t } = useTranslation()
  const navigate = useNavigate()
  const query = usePost(uuid)
  const remove = useDeletePost()
  const toast = useToast()
  const [reporting, setReporting] = useState<{ type: ReportSubject; id: string; name?: string } | null>(null)
  const post = query.data

  if (!post) {
    return (
      <div className="flex flex-col gap-6">
        <BackLink />
        {query.isError ? (
          <Card>
            <EmptyState
              icon={MessageCircle}
              tone="neutral"
              title={t('community.notFound')}
              description={errorText(query.error, t) ?? undefined}
              action={
                <ButtonLink to={paths.advocate.community()} variant="secondary" icon={ArrowLeft}>
                  {t('community.title')}
                </ButtonLink>
              }
            />
          </Card>
        ) : (
          <SkeletonCard label={t('chat.loading')} lines={6} />
        )}
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-6" data-testid="post-detail">
      <BackLink />
      <Card>
        <CardBody className="flex flex-col gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0 basis-full sm:flex-1">
              <AuthorLine author={post.author} time={post.created_at} size="md" />
            </div>
            {!post.mine && post.author ? <FollowButton uuid={post.author.uuid} /> : null}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Badge tone="primary">{post.category.name}</Badge>
            <KindBadge kind={post.kind} />
            {post.answered ? (
              <Badge tone="success" icon={CircleCheck}>
                {t('community.answered')}
              </Badge>
            ) : null}
            {post.edited ? <Badge tone="neutral">{t('community.edited')}</Badge> : null}
          </div>
          {post.status === 'removed' ? (
            <Alert tone="warning" title={t('community.removedTitle')}>
              {post.removed_reason ?? t('community.removedHint')}
            </Alert>
          ) : null}
          <h1 className="text-2xl font-bold tracking-tight break-words text-foreground">{post.title}</h1>
          <p className="text-sm leading-7 break-words whitespace-pre-line text-foreground">{post.body}</p>
          <PostFiles files={post.attachments} />
          <PostStats post={post} />
          <div className="flex flex-wrap gap-2 border-t border-border pt-3">
            {post.mine ? (
              <>
                <ButtonLink to={paths.advocate.editCommunityPost(post.uuid)} variant="secondary" size="sm" icon={Pencil}>
                  {t('community.edit')}
                </ButtonLink>
                <ConfirmAction
                  label={t('community.delete')}
                  question={t('community.deleteConfirm')}
                  confirmLabel={t('community.delete')}
                  icon={Trash2}
                  variant="danger"
                  pending={remove.isPending}
                  onConfirm={() =>
                    remove.mutate(post.uuid, {
                      onSuccess: () => {
                        toast.show({ title: t('ui.feedback.deleted'), tone: 'success' })
                        void navigate(paths.advocate.community())
                      },
                    })
                  }
                />
              </>
            ) : (
              <Button variant="ghost" size="sm" icon={Flag} onClick={() => setReporting({ type: 'post', id: post.uuid, name: post.title })}>
                {t('community.report')}
              </Button>
            )}
          </div>
          {errorText(remove.error, t) ? (
            <Alert tone="danger" role="alert">
              {errorText(remove.error, t)}
            </Alert>
          ) : null}
        </CardBody>
      </Card>
      <Comments post={post} onReport={(comment) => setReporting({ type: 'comment', id: comment.uuid })} />
      <ReportDialog target={reporting} onClose={() => setReporting(null)} />
    </div>
  )
}

function BackLink() {
  const { t } = useTranslation()
  return (
    <Breadcrumbs
      items={[
        { label: t('nav.dashboard'), to: paths.advocate.root },
        { label: t('community.title'), to: paths.advocate.community() },
      ]}
    />
  )
}

function FollowButton({ uuid }: { uuid: string }) {
  const { t } = useTranslation()
  const advocate = useCommunityAdvocate(uuid)
  const follow = useFollow()
  if (!advocate.data || advocate.data.me) return null
  const on = advocate.data.followed_by_me
  return (
    <Button size="sm" variant={on ? 'secondary' : 'primary'} icon={on ? UserCheck : UserPlus} aria-pressed={on} loading={follow.isPending} onClick={() => follow.mutate({ advocate: uuid, on: !on })}>
      {on ? t('community.following') : t('community.follow')}
    </Button>
  )
}

function CommentForm({ post, parent, onDone, autoFocus }: { post: string; parent?: string; onDone?: () => void; autoFocus?: boolean }) {
  const { t } = useTranslation()
  const overview = useCommunityOverview()
  const add = useAddComment(post)
  const [body, setBody] = useState('')
  const max = overview.data?.limits.max_comment ?? 2000
  const error = errorText(add.error, t) ?? fieldErrors(add.error).body

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (body.trim() === '') return
    add.mutate(
      { body: body.trim(), parent },
      {
        onSuccess: () => {
          setBody('')
          onDone?.()
        },
      },
    )
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2" noValidate>
      <Textarea
        label={parent ? t('community.replyLabel') : t('community.commentLabel')}
        hideLabel={Boolean(parent)}
        rows={parent ? 2 : 3}
        maxLength={max}
        value={body}
        autoFocus={autoFocus}
        onChange={(event) => setBody(event.target.value)}
        error={error}
      />
      <div className="flex justify-end gap-2">
        {onDone ? (
          <Button size="sm" variant="ghost" onClick={onDone}>
            {t('chat.cancel')}
          </Button>
        ) : null}
        <Button type="submit" size="sm" loading={add.isPending} disabled={body.trim() === ''}>
          {parent ? t('community.replySubmit') : t('community.commentSubmit')}
        </Button>
      </div>
    </form>
  )
}

function Comments({ post, onReport }: { post: CommunityPost; onReport: (comment: CommunityComment) => void }) {
  const { t } = useTranslation()
  const comments = useComments(post.uuid)
  const items = comments.data?.items ?? []
  const top = items.filter((comment) => comment.parent === null)
  const replies = (uuid: string) => items.filter((comment) => comment.parent === uuid)
  return (
    <Card id="comments">
      <CardHeader title={t('community.commentsTitle', { count: post.comment_count })} />
      <CardBody className="flex flex-col gap-5">
        {post.status !== 'removed' ? <CommentForm post={post.uuid} /> : null}
        {comments.isPending ? (
          <SkeletonRows rows={3} label={t('chat.loading')} />
        ) : top.length === 0 ? (
          <p className="text-sm text-muted">{t('community.noComments')}</p>
        ) : (
          <ul className="flex flex-col gap-4">
            {top.map((comment) => (
              <li key={comment.uuid} className="flex flex-col gap-3">
                <CommentItem comment={comment} post={post} onReport={onReport} canReply />
                {replies(comment.uuid).length > 0 ? (
                  <ul className="ml-4 flex flex-col gap-3 border-l-2 border-border pl-4 sm:ml-8">
                    {replies(comment.uuid).map((reply) => (
                      <li key={reply.uuid}>
                        <CommentItem comment={reply} post={post} onReport={onReport} />
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

function CommentItem({ comment, post, onReport, canReply = false }: { comment: CommunityComment; post: CommunityPost; onReport: (comment: CommunityComment) => void; canReply?: boolean }) {
  const { t } = useTranslation()
  const { update, remove, like, accept } = useCommentActions(post.uuid)
  const [replying, setReplying] = useState(false)
  const [editing, setEditing] = useState(false)
  const [body, setBody] = useState(comment.body)
  const accepted = post.accepted_comment === comment.uuid
  const canAccept = post.mine && post.kind === 'question' && !comment.mine
  const error = errorText(update.error ?? remove.error ?? accept.error ?? like.error, t)

  return (
    <div className={cn('flex flex-col gap-2 rounded-control p-3', accepted ? 'border border-success/40 bg-success-soft' : 'bg-surface-muted')} data-testid="comment">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <AuthorLine author={comment.author} time={comment.created_at} />
        {accepted ? (
          <Badge tone="success" icon={CircleCheck}>
            {t('community.acceptedAnswer')}
          </Badge>
        ) : null}
      </div>
      {editing ? (
        <div className="flex flex-col gap-2">
          <Textarea label={t('community.editComment')} hideLabel rows={2} value={body} onChange={(event) => setBody(event.target.value)} />
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              {t('chat.cancel')}
            </Button>
            <Button size="sm" loading={update.isPending} onClick={() => update.mutate({ comment: comment.uuid, body: body.trim() }, { onSuccess: () => setEditing(false) })}>
              {t('chat.save')}
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-sm break-words whitespace-pre-line text-foreground">
          {comment.body}
          {comment.edited ? <span className="ml-2 text-xs text-muted">({t('community.edited')})</span> : null}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1">
        <button
          type="button"
          aria-pressed={comment.liked}
          aria-label={comment.liked ? t('community.unlike', { count: comment.like_count }) : t('community.like', { count: comment.like_count })}
          onClick={() => like.mutate({ comment: comment.uuid, on: !comment.liked })}
          className={cn('inline-flex h-8 items-center gap-1 rounded-control px-2 text-xs font-medium hover:bg-surface', comment.liked ? 'text-danger-strong' : 'text-muted')}
        >
          <Heart size={14} aria-hidden className={cn(comment.liked && 'fill-current')} />
          {comment.like_count}
        </button>
        {canReply && post.status !== 'removed' ? (
          <Button size="sm" variant="ghost" icon={Reply} onClick={() => setReplying((value) => !value)}>
            {t('community.reply')}
          </Button>
        ) : null}
        {canAccept ? (
          <Button size="sm" variant="ghost" icon={CircleCheck} loading={accept.isPending} onClick={() => accept.mutate(accepted ? null : comment.uuid)}>
            {accepted ? t('community.unaccept') : t('community.accept')}
          </Button>
        ) : null}
        {comment.mine ? (
          <>
            <Button size="sm" variant="ghost" icon={Pencil} onClick={() => setEditing(true)}>
              {t('community.edit')}
            </Button>
            <ConfirmAction label={t('community.delete')} question={t('community.deleteCommentConfirm')} confirmLabel={t('community.delete')} icon={Trash2} variant="ghost" pending={remove.isPending} onConfirm={() => remove.mutate(comment.uuid)} />
          </>
        ) : (
          <Button size="sm" variant="ghost" icon={Flag} onClick={() => onReport(comment)}>
            {t('community.report')}
          </Button>
        )}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-danger-strong">
          {error}
        </p>
      ) : null}
      {replying ? <CommentForm post={post.uuid} parent={comment.uuid} onDone={() => setReplying(false)} autoFocus /> : null}
    </div>
  )
}
