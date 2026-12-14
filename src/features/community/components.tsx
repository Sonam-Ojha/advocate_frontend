import { BadgeCheck, Bookmark, CircleCheck, Download, Heart, MessageCircle } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, Card, Skeleton } from '@/components/ui'
import { useBlobSrc } from '@/features/chat/blob'
import { ChatAvatar } from '@/features/chat/components'
import { FileTypeIcon } from '@/features/chat/FileTypeIcon'
import { formatListTime } from '@/features/chat/format'
import { formatBytes } from '@/features/documents/format'
import { ApiError, saveBlob } from '@/lib/api/client'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'
import { downloadPostFile, usePostFile, usePostReaction } from './queries'
import type { CommunityAuthor, CommunityPost, PostAttachment } from './types'

/** The platform's verified badge (only from `verified`, never from the advocate). */
export function VerifiedMark() {
  const { t } = useTranslation()
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-success-strong" data-testid="verified-badge">
      <BadgeCheck size={14} aria-hidden />
      {t('community.verified')}
    </span>
  )
}

/** Author line: initials, name (opens their posts), verified badge, headline. */
export function AuthorLine({ author, time, size = 'sm' }: { author: CommunityAuthor | null; time?: string | null; size?: 'sm' | 'md' }) {
  const { t, i18n } = useTranslation()
  if (!author) return <p className="text-sm text-muted">{t('community.unknownAuthor')}</p>
  return (
    <div className="flex min-w-0 items-center gap-3">
      <ChatAvatar initials={author.initials} size={size === 'md' ? 'md' : 'sm'} />
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 text-sm">
          <Link to={paths.advocate.community(`author=${author.uuid}`)} className="font-semibold text-foreground hover:underline">
            {author.name}
          </Link>
          {author.verified ? <VerifiedMark /> : null}
        </p>
        <p className="truncate text-xs text-muted">
          {[author.headline, author.city, time ? formatListTime(time, t, i18n.resolvedLanguage) : null].filter(Boolean).join(' · ')}
        </p>
      </div>
    </div>
  )
}

export function KindBadge({ kind }: { kind: CommunityPost['kind'] }) {
  const { t } = useTranslation()
  return <Badge tone={kind === 'question' ? 'warning' : kind === 'knowledge' ? 'accent' : 'neutral'}>{t(`community.kinds.${kind}`)}</Badge>
}

/** Like, comment and bookmark counts with the toggles. */
export function PostStats({ post }: { post: CommunityPost }) {
  const { t } = useTranslation()
  const react = usePostReaction()
  return (
    <div className="flex flex-wrap items-center gap-1 text-sm">
      <button
        type="button"
        aria-pressed={post.liked}
        aria-label={post.liked ? t('community.unlike', { count: post.like_count }) : t('community.like', { count: post.like_count })}
        onClick={() => react.mutate({ post: post.uuid, kind: 'like', on: !post.liked })}
        className={cn('inline-flex h-9 items-center gap-1.5 rounded-control px-2 font-medium hover:bg-surface-muted', post.liked ? 'text-danger-strong' : 'text-muted')}
        data-testid="like-button"
      >
        <Heart size={16} aria-hidden className={cn(post.liked && 'fill-current')} />
        {post.like_count}
      </button>
      <Link
        to={`${paths.advocate.communityPost(post.uuid)}#comments`}
        className="inline-flex h-9 items-center gap-1.5 rounded-control px-2 font-medium text-muted hover:bg-surface-muted"
        aria-label={t('community.comments', { count: post.comment_count })}
      >
        <MessageCircle size={16} aria-hidden />
        {post.comment_count}
      </Link>
      <button
        type="button"
        aria-pressed={post.bookmarked}
        aria-label={post.bookmarked ? t('community.unbookmark') : t('community.bookmark')}
        onClick={() => react.mutate({ post: post.uuid, kind: 'bookmark', on: !post.bookmarked })}
        className={cn('ml-auto inline-flex h-9 items-center gap-1.5 rounded-control px-2 font-medium hover:bg-surface-muted', post.bookmarked ? 'text-primary' : 'text-muted')}
      >
        <Bookmark size={16} aria-hidden className={cn(post.bookmarked && 'fill-current')} />
        <span className="hidden sm:inline">{post.bookmarked ? t('community.bookmarked') : t('community.save')}</span>
      </button>
    </div>
  )
}

/** A post in the feed: author, category and kind, title, the start of the text, counts. */
export function PostCard({ post }: { post: CommunityPost }) {
  const { t } = useTranslation()
  return (
    <Card className="flex flex-col gap-3 p-4 sm:p-5" data-testid="post-card">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 basis-full sm:flex-1">
          <AuthorLine author={post.author} time={post.created_at} />
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Badge tone="primary">{post.category.name}</Badge>
          <KindBadge kind={post.kind} />
          {post.answered ? (
            <Badge tone="success" icon={CircleCheck}>
              {t('community.answered')}
            </Badge>
          ) : null}
        </div>
      </div>
      <Link to={paths.advocate.communityPost(post.uuid)} className="group">
        <h2 className="text-base font-semibold break-words text-foreground group-hover:text-primary">{post.title}</h2>
        <p className="mt-1 line-clamp-4 text-sm break-words whitespace-pre-line text-muted">{post.body}</p>
        {post.truncated ? <span className="mt-1 inline-block text-sm font-medium text-primary">{t('community.readMore')}</span> : null}
      </Link>
      <PostStats post={post} />
    </Card>
  )
}

export function PostCardSkeleton() {
  return (
    <Card className="flex flex-col gap-3 p-5" aria-hidden>
      <div className="flex items-center gap-3">
        <Skeleton className="size-8 rounded-pill" />
        <Skeleton className="h-3.5 w-40" />
      </div>
      <Skeleton className="h-4 w-3/4" />
      <Skeleton className="h-3 w-full" />
      <Skeleton className="h-3 w-5/6" />
    </Card>
  )
}

function PostImage({ file }: { file: PostAttachment }) {
  const query = usePostFile(file.uuid, true)
  const image = useBlobSrc<HTMLImageElement>(query.data?.blob)
  if (query.isPending) return <Skeleton className="h-48 w-full rounded-control" />
  if (!query.data) return <FileChip file={file} />
  return <img ref={image} alt={file.name} className="max-h-96 w-full rounded-control border border-border object-contain" />
}

function FileChip({ file }: { file: PostAttachment }) {
  const { t, i18n } = useTranslation()
  const [error, setError] = useState<string | null>(null)
  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => {
          setError(null)
          downloadPostFile(file.uuid)
            .then((blob) => saveBlob(blob, file.name))
            .catch((cause: unknown) => setError(cause instanceof ApiError ? cause.message : t('chat.attachments.downloadFailed')))
        }}
        className="flex w-full max-w-sm items-center gap-3 rounded-control border border-border bg-surface-muted p-2 text-left hover:bg-surface"
        aria-label={t('chat.attachments.download', { name: file.name })}
      >
        <FileTypeIcon extension={file.extension} className="shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">{file.name}</span>
          <span className="block text-xs text-muted">{formatBytes(file.size_bytes, i18n.resolvedLanguage)}</span>
        </span>
        <Download size={16} aria-hidden className="shrink-0 text-muted" />
      </button>
      {error ? (
        <p role="alert" className="text-xs text-danger-strong">
          {error}
        </p>
      ) : null}
    </div>
  )
}

export function PostFiles({ files }: { files: PostAttachment[] }) {
  if (files.length === 0) return null
  return (
    <div className="flex flex-col gap-2">
      {files.map((file) => (file.kind === 'image' ? <PostImage key={file.uuid} file={file} /> : <FileChip key={file.uuid} file={file} />))}
    </div>
  )
}
