import { FileText, Image as ImageIcon, Mic, Search, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Alert, Button, ButtonLink, Checkbox, Dialog, EmptyState, Input, Select, SkeletonRows, Tabs, Textarea } from '@/components/ui'
import { useDebouncedValue } from '@/features/practice/hooks'
import { ApiError } from '@/lib/api/client'
import { AttachmentImage, DocumentChip, VoicePlayer } from './Attachments'
import { ChatAvatar } from './components'
import { formatListTime, previewText } from './format'
import { useChatSearch, useContacts, useForwardMessage, useInbox, useMedia, useOpenDirect, useReport } from './queries'
import { REPORT_REASONS, type Contact, type Message, type ReportReason, type ReportSubject } from './types'

/** "New chat": the people I may message (`chat/contacts`); picking one opens the direct conversation. */
export function ContactPicker({ open, onClose, chatPath, newGroupPath }: { open: boolean; onClose: () => void; chatPath: (uuid: string) => string; newGroupPath?: string }) {
  const { t } = useTranslation()
  const [q, setQ] = useState('')
  const search = useDebouncedValue(q)
  const contacts = useContacts(search, open)
  const openDirect = useOpenDirect()
  const navigate = useNavigate()

  const pick = (contact: Contact) =>
    openDirect.mutate(contact.uuid, {
      onSuccess: (conversation) => {
        onClose()
        navigate(chatPath(conversation.uuid))
      },
    })

  return (
    <Dialog open={open} onClose={onClose} title={t('chat.newChat.title')} description={t('chat.newChat.description')} closeLabel={t('chat.close')}>
      <div className="flex flex-col gap-3">
        <Input label={t('chat.newChat.search')} hideLabel type="search" placeholder={t('chat.newChat.search')} value={q} onChange={(event) => setQ(event.target.value)} />
        {newGroupPath ? (
          <ButtonLink to={newGroupPath} variant="secondary" icon={UsersRound} onClick={onClose}>
            {t('chat.groups.create')}
          </ButtonLink>
        ) : null}
        {openDirect.error ? (
          <Alert tone="danger" role="alert">
            {openDirect.error instanceof ApiError ? openDirect.error.message : t('chat.errors.generic')}
          </Alert>
        ) : null}
        {contacts.isPending ? (
          <SkeletonRows rows={4} label={t('chat.loading')} />
        ) : (contacts.data?.items.length ?? 0) === 0 ? (
          <p className="py-6 text-center text-sm text-muted">{t('chat.newChat.empty')}</p>
        ) : (
          <ul className="flex flex-col" aria-label={t('chat.newChat.contacts')}>
            {contacts.data?.items.map((contact) => (
              <li key={contact.uuid}>
                <button
                  type="button"
                  disabled={openDirect.isPending}
                  onClick={() => pick(contact)}
                  className="flex w-full items-center gap-3 rounded-control px-2 py-2 text-left hover:bg-surface-muted"
                  data-testid="contact-row"
                >
                  <ChatAvatar initials={contact.initials} online={Boolean(contact.presence?.online)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{contact.name}</span>
                    <span className="block text-xs text-muted">{t(`chat.relation.${contact.relation}`)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}

/** Report a message, person, group, post or comment (reason + optional details). */
export function ReportDialog({ target, onClose }: { target: { type: ReportSubject; id: string; name?: string } | null; onClose: () => void }) {
  const { t } = useTranslation()
  const report = useReport()
  const [reason, setReason] = useState<ReportReason>('spam')
  const [details, setDetails] = useState('')
  const [done, setDone] = useState(false)

  const close = () => {
    setDone(false)
    setDetails('')
    setReason('spam')
    report.reset()
    onClose()
  }

  return (
    <Dialog
      open={target !== null}
      onClose={close}
      title={t('chat.report.title')}
      description={t(`chat.report.about.${target?.type ?? 'message'}`, { name: target?.name ?? '' })}
      closeLabel={t('chat.close')}
      footer={
        done ? (
          <Button onClick={close}>{t('chat.close')}</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>
              {t('chat.cancel')}
            </Button>
            <Button
              variant="danger"
              loading={report.isPending}
              onClick={() =>
                target &&
                report.mutate({ type: target.type, id: target.id, reason, details: details.trim() || null }, { onSuccess: () => setDone(true) })
              }
            >
              {t('chat.report.submit')}
            </Button>
          </>
        )
      }
    >
      {done ? (
        <Alert tone="success" role="status">
          {t('chat.report.done')}
        </Alert>
      ) : (
        <div className="flex flex-col gap-4">
          <Select label={t('chat.report.reason')} value={reason} onChange={(event) => setReason(event.target.value as ReportReason)}>
            {REPORT_REASONS.map((value) => (
              <option key={value} value={value}>
                {t(`chat.report.reasons.${value}`)}
              </option>
            ))}
          </Select>
          <Textarea label={t('chat.report.details')} hint={t('chat.report.detailsHint')} value={details} maxLength={1000} onChange={(event) => setDetails(event.target.value)} />
          <p className="text-xs text-muted">{t('chat.report.privacy')}</p>
          {report.error ? (
            <Alert tone="danger" role="alert">
              {report.error instanceof ApiError ? report.error.message : t('chat.errors.generic')}
            </Alert>
          ) : null}
        </div>
      )}
    </Dialog>
  )
}

/** Forward a message to up to five of my conversations (the server keeps case files inside their case). */
export function ForwardDialog({ message, from, onClose }: { message: Message | null; from: string; onClose: () => void }) {
  const { t } = useTranslation()
  const inbox = useInbox('all', '', message !== null)
  const forward = useForwardMessage()
  const [selected, setSelected] = useState<string[]>([])
  const [done, setDone] = useState<number | null>(null)
  const conversations = (inbox.data?.pages.flatMap((page) => page.items) ?? []).filter((item) => item.uuid !== from && !item.closed)

  const close = () => {
    setSelected([])
    setDone(null)
    forward.reset()
    onClose()
  }

  return (
    <Dialog
      open={message !== null}
      onClose={close}
      title={t('chat.forward.title')}
      description={t('chat.forward.description')}
      closeLabel={t('chat.close')}
      footer={
        done !== null ? (
          <Button onClick={close}>{t('chat.close')}</Button>
        ) : (
          <>
            <Button variant="ghost" onClick={close}>
              {t('chat.cancel')}
            </Button>
            <Button
              disabled={selected.length === 0}
              loading={forward.isPending}
              onClick={() => message && forward.mutate({ message: message.uuid, conversations: selected }, { onSuccess: (result) => setDone(result.count) })}
            >
              {t('chat.forward.submit', { count: selected.length })}
            </Button>
          </>
        )
      }
    >
      {done !== null ? (
        <Alert tone="success" role="status">
          {t('chat.forward.done', { count: done })}
        </Alert>
      ) : (
        <div className="flex flex-col gap-3">
          {forward.error ? (
            <Alert tone="danger" role="alert">
              {forward.error instanceof ApiError ? forward.error.message : t('chat.errors.generic')}
            </Alert>
          ) : null}
          {inbox.isPending ? (
            <SkeletonRows rows={4} label={t('chat.loading')} />
          ) : conversations.length === 0 ? (
            <p className="text-sm text-muted">{t('chat.forward.none')}</p>
          ) : (
            <ul className="flex flex-col gap-1">
              {conversations.map((conversation) => (
                <li key={conversation.uuid} className="flex items-center gap-3 rounded-control px-2 py-1.5 hover:bg-surface-muted">
                  <ChatAvatar initials={conversation.initials} size="sm" />
                  <Checkbox
                    className="min-w-0 flex-1"
                    label={conversation.title}
                    checked={selected.includes(conversation.uuid)}
                    disabled={!selected.includes(conversation.uuid) && selected.length >= 5}
                    onChange={(event) =>
                      setSelected((list) => (event.target.checked ? [...list, conversation.uuid] : list.filter((uuid) => uuid !== conversation.uuid)))
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </Dialog>
  )
}

type MediaKind = 'image' | 'document' | 'audio'

/** Photos, documents and voice messages shared in a conversation. */
export function MediaLibrary({ conversation, open, onClose }: { conversation: string; open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const [kind, setKind] = useState<MediaKind>('image')
  const media = useMedia(conversation, kind, open)
  const items = media.data?.items ?? []
  const label = t('chat.media.kinds')
  return (
    <Dialog open={open} onClose={onClose} title={t('chat.media.title')} closeLabel={t('chat.close')} variant="drawer">
      <div className="flex flex-col gap-4">
        <Tabs
          label={label}
          value={kind}
          onChange={setKind}
          items={[
            { value: 'image', label: t('chat.media.images') },
            { value: 'document', label: t('chat.media.documents') },
            { value: 'audio', label: t('chat.media.audio') },
          ]}
        />
        {media.isPending ? (
          <SkeletonRows rows={3} label={t('chat.loading')} avatar={false} />
        ) : items.length === 0 ? (
          <EmptyState icon={kind === 'image' ? ImageIcon : kind === 'audio' ? Mic : FileText} title={t(`chat.media.empty.${kind}`)} />
        ) : kind === 'image' ? (
          <ul className="grid grid-cols-2 gap-2">
            {items.map((item) => (
              <li key={item.uuid}>
                <AttachmentImage attachment={item} className="w-full" />
              </li>
            ))}
          </ul>
        ) : (
          <ul className="flex flex-col gap-3">
            {items.map((item) => (
              <li key={item.uuid} className="flex flex-col gap-1">
                {kind === 'audio' ? <VoicePlayer attachment={item} /> : <DocumentChip attachment={item} />}
                <span className="text-xs text-muted">
                  {[item.sender_name, formatListTime(item.created_at, t, i18n.resolvedLanguage)].filter(Boolean).join(' · ')}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}

/** Search inside one conversation (the server searches my conversations; hits are filtered to this one). */
export function ConversationSearch({ conversation, open, onClose }: { conversation: string; open: boolean; onClose: () => void }) {
  const { t, i18n } = useTranslation()
  const [q, setQ] = useState('')
  const term = useDebouncedValue(q)
  const search = useChatSearch(open ? term : '')
  const hits = (search.data?.items ?? []).filter((hit) => hit.conversation.uuid === conversation)
  return (
    <Dialog open={open} onClose={onClose} title={t('chat.search.inConversation')} closeLabel={t('chat.close')} variant="drawer">
      <div className="flex flex-col gap-3">
        <Input label={t('chat.search.label')} hideLabel type="search" placeholder={t('chat.search.placeholder')} value={q} onChange={(event) => setQ(event.target.value)} />
        {term.trim().length < 2 ? (
          <p className="text-sm text-muted">{t('chat.search.minLength')}</p>
        ) : search.isPending ? (
          <SkeletonRows rows={3} label={t('chat.loading')} avatar={false} />
        ) : hits.length === 0 ? (
          <EmptyState icon={Search} title={t('chat.search.none')} />
        ) : (
          <ul className="flex flex-col divide-y divide-border" aria-label={t('chat.search.results')}>
            {hits.map((hit) => (
              <li key={hit.message.uuid} className="py-2">
                <p className="text-xs text-muted">
                  {[hit.message.mine ? t('chat.you') : hit.message.sender_name, formatListTime(hit.message.created_at, t, i18n.resolvedLanguage)].filter(Boolean).join(' · ')}
                </p>
                <p className="text-sm break-words whitespace-pre-wrap text-foreground">{previewText({ ...hit.message, mine: false }, { type: 'direct' }, t)}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Dialog>
  )
}

