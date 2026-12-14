import { Archive, CheckCircle2, Eye, Megaphone, Save, Send, Trash2, Users, XCircle } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  Checkbox,
  ConfirmDialog,
  Dialog,
  FormActions,
  FormSection,
  Input,
  PageHeader,
  QueryStates,
  Select,
  StatCard,
  TabPanel,
  Tabs,
  Textarea,
  useToast,
} from '@/components/ui'
import { audienceLabel, audienceOfRoles } from '@/features/admin/audience'
import { useAdminAccess } from '@/features/admin/access'
import { announcementPriorityTone, announcementStateTone, contentError, fromLocalInput, toLocalInput } from '@/features/admin/content/format'
import { useAdminAnnouncement, useAnnouncementPreview, useAudiencePlans, useContentWrite } from '@/features/admin/content/queries'
import {
  ANNOUNCEMENT_PRIORITIES,
  ANNOUNCEMENT_ROLES,
  ANNOUNCEMENT_PLACEMENTS,
  ANNOUNCEMENT_TYPES,
  type AdminAnnouncement,
  type AdminAnnouncementDetail,
  type AnnouncementInput,
  type AnnouncementPriority,
  type AnnouncementRole,
  type AnnouncementPlacement,
  type AnnouncementType,
} from '@/features/admin/content/types'
import { fieldErrors } from '@/features/auth/formErrors'
import { planName } from '@/features/billing/admin/names'
import { PlainText } from '@/features/content/components'
import { formatDateTime } from '@/features/dashboard/format'
import { DetailList } from '@/features/practice/components'
import { paths } from '@/routes/paths'

/** `/admin/announcements/new` creates; `/admin/announcements/:uuid` shows, edits and publishes. */
export function AdminAnnouncementPage() {
  const { uuid = '' } = useParams()
  const { t } = useTranslation()
  const isNew = uuid === 'new'
  const query = useAdminAnnouncement(uuid, !isNew)
  const crumbs = [{ label: t('adminContent.announcements.title'), to: paths.admin.announcements }]

  if (!isNew && !query.data) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader breadcrumbs={crumbs} title={t('adminContent.announcements.one')} />
        <QueryStates skeleton="form" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} backTo={paths.admin.announcements} />
      </div>
    )
  }
  // A fresh form whenever the server's copy changes (after a save, publish or archive).
  return <AnnouncementEditor key={query.data?.updated_at ?? 'new'} announcement={query.data ?? null} />
}

function initialInput(a: AdminAnnouncement | null): AnnouncementInput {
  return {
    type: a?.type ?? 'general',
    priority: a?.priority ?? 'normal',
    title_en: a?.title_en ?? '',
    title_hi: a?.title_hi ?? '',
    body_en: a?.body_en ?? '',
    body_hi: a?.body_hi ?? '',
    audience_roles: a?.audience.roles ?? ['advocate', 'client'],
    audience_plans: a?.audience.plans.map((plan) => plan.uuid) ?? [],
    verified_only: a?.audience.verified_only ?? false,
    requires_acknowledgement: a?.requires_acknowledgement ?? false,
    dismissible: a?.dismissible ?? true,
    notify: a?.notify ?? false,
    starts_at: toLocalInput(a?.starts_at),
    ends_at: toLocalInput(a?.ends_at),
    placement: a?.placement ?? 'card',
    link_url: a?.link_url ?? '',
    link_label_en: a?.link_label_en ?? '',
    link_label_hi: a?.link_label_hi ?? '',
  }
}

type Dialogs = 'preview' | 'publish' | 'archive' | 'delete' | null

function AnnouncementEditor({ announcement }: { announcement: AdminAnnouncementDetail | null }) {
  const { t, i18n } = useTranslation()
  const { can } = useAdminAccess()
  const navigate = useNavigate()
  const toast = useToast()
  const [input, setInput] = useState<AnnouncementInput>(() => initialInput(announcement))
  const [dialog, setDialog] = useState<Dialogs>(null)
  const [reason, setReason] = useState('')
  const isNew = announcement === null
  const archived = announcement?.status === 'archived'
  const editable = !archived && (isNew ? can('announcements.create') : can('announcements.edit'))
  const plans = useAudiencePlans(editable && can('billing.view'))
  const language = i18n.resolvedLanguage
  const set = <K extends keyof AnnouncementInput>(key: K, value: AnnouncementInput[K]) => setInput((current) => ({ ...current, [key]: value }))

  const save = useContentWrite<void, AdminAnnouncement>(() => ({
    path: isNew ? '/admin/announcements' : `/admin/announcements/${announcement?.uuid}`,
    method: isNew ? 'POST' : 'PATCH',
    body: {
      ...input,
      title_hi: input.title_hi?.trim() || null,
      body_hi: input.body_hi?.trim() || null,
      audience_plans: input.audience_roles.includes('advocate') ? input.audience_plans : [],
      verified_only: input.audience_roles.includes('advocate') ? input.verified_only : false,
      starts_at: fromLocalInput(input.starts_at ?? ''),
      ends_at: fromLocalInput(input.ends_at ?? ''),
      link_url: input.link_url?.trim() || null,
      link_label_en: input.link_url?.trim() ? input.link_label_en?.trim() || null : null,
      link_label_hi: input.link_url?.trim() ? input.link_label_hi?.trim() || null : null,
    },
  }))
  const action = useContentWrite<'publish' | 'archive' | 'delete'>((kind) => ({
    path: kind === 'delete' ? `/admin/announcements/${announcement?.uuid}` : `/admin/announcements/${announcement?.uuid}/${kind}`,
    method: kind === 'delete' ? 'DELETE' : 'POST',
    body: kind === 'archive' ? { reason: reason.trim() || null } : undefined,
  }))
  const errors = fieldErrors(save.error)
  const failure = contentError(save.error, t)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    save.mutate(undefined, {
      onSuccess: ({ data, message }) => {
        toast.show({ title: message ?? t('adminContent.saved'), tone: 'success' })
        if (isNew) navigate(paths.admin.announcement(data.uuid), { replace: true })
      },
    })
  }

  const run = (kind: 'publish' | 'archive' | 'delete') =>
    action.mutate(kind, {
      onSuccess: ({ message }) => {
        setDialog(null)
        toast.show({ title: message ?? t('adminContent.saved'), tone: 'success' })
        if (kind === 'delete') navigate(paths.admin.announcements, { replace: true })
      },
      onError: (error) => {
        setDialog(null)
        toast.show({ title: contentError(error, t) ?? '', tone: 'danger' })
      },
    })

  const toggleRole = (role: AnnouncementRole, on: boolean) =>
    set('audience_roles', on ? [...new Set([...input.audience_roles, role])] : input.audience_roles.filter((value) => value !== role))
  const togglePlan = (uuid: string, on: boolean) =>
    set('audience_plans', on ? [...new Set([...input.audience_plans, uuid])] : input.audience_plans.filter((value) => value !== uuid))
  const forAdvocates = input.audience_roles.includes('advocate')
  const valid = input.title_en.trim().length >= 3 && input.body_en.trim().length >= 3 && input.audience_roles.length > 0
  const knownPlans = plans.data?.plans ?? []
  const otherPlans = (announcement?.audience.plans ?? []).filter((plan) => !knownPlans.some((known) => known.uuid === plan.uuid))

  return (
    <div className="flex flex-col gap-6" data-testid="admin-announcement">
      <PageHeader
        breadcrumbs={[{ label: t('adminContent.announcements.title'), to: paths.admin.announcements }]}
        title={announcement ? announcement.title_en : t('adminContent.announcements.create')}
        meta={
          announcement ? (
            <>
              <Badge tone={announcementStateTone[announcement.state]}>{t(`adminContent.announcements.states.${announcement.state}`)}</Badge>
              <Badge tone={announcementPriorityTone[announcement.priority]}>{t(`adminContent.announcements.priorities.${announcement.priority}`)}</Badge>
              <span>{t(`adminContent.announcements.types.${announcement.type}`)}</span>
            </>
          ) : undefined
        }
        actions={
          announcement ? (
            <>
              <Button variant="secondary" icon={Eye} onClick={() => setDialog('preview')}>
                {t('adminContent.announcements.preview')}
              </Button>
              {announcement.status === 'draft' && can('announcements.edit') ? (
                <Button icon={Send} onClick={() => setDialog('publish')}>
                  {t('adminContent.announcements.publish')}
                </Button>
              ) : null}
              {!archived && can('announcements.edit') ? (
                <Button variant="secondary" icon={Archive} onClick={() => setDialog('archive')}>
                  {t('adminContent.announcements.archive')}
                </Button>
              ) : null}
              {announcement.status === 'draft' && can('announcements.delete') ? (
                <Button variant="danger" icon={Trash2} onClick={() => setDialog('delete')}>
                  {t('adminContent.announcements.delete')}
                </Button>
              ) : null}
            </>
          ) : undefined
        }
      />

      {announcement?.stats ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="announcement-stats">
          <StatCard icon={Users} label={t('adminContent.announcements.stats.audience')} value={announcement.stats.audience_estimate} />
          <StatCard icon={Eye} tone="accent" label={t('adminContent.announcements.stats.seen')} value={announcement.stats.seen} />
          <StatCard icon={CheckCircle2} tone="success" label={t('adminContent.announcements.stats.acknowledged')} value={announcement.stats.acknowledged} />
          <StatCard icon={XCircle} tone="neutral" label={t('adminContent.announcements.stats.dismissed')} value={announcement.stats.dismissed} />
        </div>
      ) : null}

      {archived ? <Alert tone="info">{t('adminContent.announcements.archivedNotice')}</Alert> : null}
      {announcement?.status === 'published' && editable ? <Alert tone="warning">{t('adminContent.announcements.publishedEditNotice')}</Alert> : null}

      <form onSubmit={submit} noValidate className="flex flex-col gap-6" data-testid="announcement-form">
        {failure && Object.keys(errors).length === 0 ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        <fieldset disabled={!editable} className="flex min-w-0 flex-col gap-6">
          <FormSection title={t('adminContent.announcements.sections.kind')}>
            <Select label={t('adminContent.announcements.type')} value={input.type} onChange={(e) => set('type', e.target.value as AnnouncementType)} error={errors.type}>
              {ANNOUNCEMENT_TYPES.map((value) => (
                <option key={value} value={value}>
                  {t(`adminContent.announcements.types.${value}`)}
                </option>
              ))}
            </Select>
            <Select
              label={t('adminContent.announcements.table.priority')}
              value={input.priority}
              onChange={(e) => set('priority', e.target.value as AnnouncementPriority)}
              error={errors.priority}
            >
              {ANNOUNCEMENT_PRIORITIES.map((value) => (
                <option key={value} value={value}>
                  {t(`adminContent.announcements.priorities.${value}`)}
                </option>
              ))}
            </Select>
          </FormSection>
          <FormSection title={t('adminControl.announcements.placement')} description={t('adminControl.announcements.placementHint')}>
            <Select
              label={t('adminControl.announcements.placement')}
              value={input.placement}
              onChange={(e) => set('placement', e.target.value as AnnouncementPlacement)}
              error={errors.placement}
            >
              {ANNOUNCEMENT_PLACEMENTS.map((value) => (
                <option key={value} value={value}>
                  {t(`adminControl.announcements.placements.${value}`)}
                </option>
              ))}
            </Select>
            <Input
              type="url"
              label={t('adminControl.announcements.linkUrl')}
              hint={t('adminControl.announcements.linkUrlHint')}
              value={input.link_url ?? ''}
              onChange={(e) => set('link_url', e.target.value)}
              maxLength={500}
              error={errors.link_url}
            />
            {input.link_url?.trim() ? (
              <>
                <Input
                  label={t('adminControl.announcements.linkLabelEn')}
                  hint={t('adminControl.announcements.linkLabelHint')}
                  value={input.link_label_en ?? ''}
                  onChange={(e) => set('link_label_en', e.target.value)}
                  maxLength={60}
                  error={errors.link_label_en}
                  required
                />
                <Input
                  label={t('adminControl.announcements.linkLabelHi')}
                  value={input.link_label_hi ?? ''}
                  onChange={(e) => set('link_label_hi', e.target.value)}
                  maxLength={60}
                  error={errors.link_label_hi}
                  lang="hi"
                />
              </>
            ) : null}
          </FormSection>
          <FormSection title={t('adminContent.announcements.sections.english')} columns={1}>
            <Input label={t('adminContent.announcements.titleEn')} value={input.title_en} onChange={(e) => set('title_en', e.target.value)} maxLength={200} error={errors.title_en} required />
            <Textarea label={t('adminContent.announcements.bodyEn')} hint={t('adminContent.plainTextHint')} value={input.body_en} onChange={(e) => set('body_en', e.target.value)} rows={6} maxLength={5000} error={errors.body_en} required />
          </FormSection>
          <FormSection title={t('adminContent.announcements.sections.hindi')} description={t('adminContent.announcements.hindiHelp')} columns={1}>
            <Input label={t('adminContent.announcements.titleHi')} value={input.title_hi ?? ''} onChange={(e) => set('title_hi', e.target.value)} maxLength={200} error={errors.title_hi} lang="hi" />
            <Textarea label={t('adminContent.announcements.bodyHi')} value={input.body_hi ?? ''} onChange={(e) => set('body_hi', e.target.value)} rows={6} maxLength={5000} error={errors.body_hi} lang="hi" />
          </FormSection>
          <FormSection title={t('adminContent.announcements.sections.audience')} description={t('adminContent.announcements.audienceHelp')} columns={1}>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 text-sm font-medium text-foreground">{t('adminContent.announcements.roles.label')}</legend>
              {ANNOUNCEMENT_ROLES.map((role) => (
                <Checkbox key={role} label={t(`adminContent.announcements.roles.${role}`)} checked={input.audience_roles.includes(role)} onChange={(e) => toggleRole(role, e.target.checked)} />
              ))}
              <p className="text-xs text-muted">{t('consoleAudience.rolesHelp')}</p>
              <p className={input.audience_roles.length > 0 ? 'text-sm font-medium text-foreground' : 'text-sm font-medium text-danger-strong'} role="status" aria-live="polite" data-testid="announcement-audience">
                {`${t('consoleAudience.label')}: ${audienceLabel(t, audienceOfRoles(input.audience_roles))}`}
              </p>
              {errors.audience_roles ? <p className="text-xs font-medium text-danger-strong">{errors.audience_roles}</p> : null}
            </fieldset>
            {forAdvocates ? (
              <>
                <Checkbox label={t('adminContent.announcements.verifiedOnly')} checked={input.verified_only} onChange={(e) => set('verified_only', e.target.checked)} />
                <fieldset className="flex flex-col gap-2">
                  <legend className="mb-1 text-sm font-medium text-foreground">{t('adminContent.announcements.plans')}</legend>
                  <p className="text-xs text-muted">{t('adminContent.announcements.plansHelp')}</p>
                  {knownPlans.map((plan) => (
                    <Checkbox
                      key={plan.uuid}
                      label={`${planName(plan, language)} (${plan.code})`}
                      checked={input.audience_plans.includes(plan.uuid)}
                      onChange={(e) => togglePlan(plan.uuid, e.target.checked)}
                    />
                  ))}
                  {otherPlans.map((plan) => (
                    <Checkbox
                      key={plan.uuid}
                      label={plan.name ?? plan.code ?? plan.uuid}
                      checked={input.audience_plans.includes(plan.uuid)}
                      onChange={(e) => togglePlan(plan.uuid, e.target.checked)}
                    />
                  ))}
                  {!can('billing.view') ? <p className="text-xs text-muted">{t('adminContent.announcements.plansNeedBilling')}</p> : null}
                  {errors.audience_plans || errors['audience_plans.0'] ? (
                    <p className="text-xs font-medium text-danger-strong">{errors.audience_plans ?? errors['audience_plans.0']}</p>
                  ) : null}
                </fieldset>
              </>
            ) : null}
          </FormSection>
          <FormSection title={t('adminContent.announcements.sections.schedule')} description={t('adminContent.announcements.scheduleHelp')}>
            <Input type="datetime-local" label={t('adminContent.announcements.startsAt')} value={input.starts_at ?? ''} onChange={(e) => set('starts_at', e.target.value)} error={errors.starts_at} />
            <Input type="datetime-local" label={t('adminContent.announcements.endsAt')} value={input.ends_at ?? ''} onChange={(e) => set('ends_at', e.target.value)} error={errors.ends_at} />
            <div className="flex flex-col gap-2 sm:col-span-2">
              <Checkbox label={t('adminContent.announcements.requiresAck')} checked={input.requires_acknowledgement} onChange={(e) => set('requires_acknowledgement', e.target.checked)} />
              <Checkbox label={t('adminContent.announcements.dismissible')} checked={input.dismissible} onChange={(e) => set('dismissible', e.target.checked)} />
              <Checkbox label={t('adminContent.announcements.notify')} checked={input.notify} onChange={(e) => set('notify', e.target.checked)} />
            </div>
          </FormSection>
        </fieldset>
        {editable ? (
          <FormActions sticky note={isNew ? t('adminContent.announcements.draftNote') : undefined}>
            <Button type="submit" icon={Save} loading={save.isPending} disabled={!valid}>
              {isNew ? t('adminContent.announcements.saveDraft') : t('adminContent.save')}
            </Button>
          </FormActions>
        ) : null}
      </form>

      {announcement ? (
        <Card>
          <CardHeader title={t('adminContent.announcements.record')} />
          <CardBody>
            <DetailList
              items={[
                { label: t('adminContent.createdBy'), value: announcement.created_by ? `${announcement.created_by.name} · ${formatDateTime(announcement.created_at, language)}` : formatDateTime(announcement.created_at, language) },
                {
                  label: t('adminContent.announcements.publishedBy'),
                  value: announcement.published_at ? `${announcement.published_by?.name ?? '—'} · ${formatDateTime(announcement.published_at, language)}` : null,
                },
                { label: t('adminContent.announcements.notificationQueued'), value: formatDateTime(announcement.notification_queued_at, language) },
                { label: t('adminContent.announcements.archivedAt'), value: formatDateTime(announcement.archived_at, language) },
              ]}
            />
          </CardBody>
        </Card>
      ) : null}

      {announcement && dialog === 'preview' ? <PreviewDialog uuid={announcement.uuid} onClose={() => setDialog(null)} /> : null}
      <ConfirmDialog
        open={dialog === 'publish'}
        title={t('adminContent.announcements.publishTitle')}
        description={t(input.notify ? 'adminContent.announcements.publishHelpNotify' : 'adminContent.announcements.publishHelp')}
        confirmLabel={t('adminContent.announcements.publish')}
        loading={action.isPending}
        onConfirm={() => run('publish')}
        onCancel={() => setDialog(null)}
      />
      <ConfirmDialog
        open={dialog === 'archive'}
        title={t('adminContent.announcements.archiveTitle')}
        description={t('adminContent.announcements.archiveHelp')}
        confirmLabel={t('adminContent.announcements.archive')}
        tone="danger"
        loading={action.isPending}
        onConfirm={() => run('archive')}
        onCancel={() => setDialog(null)}
      >
        <Textarea label={t('adminContent.reasonOptional')} value={reason} onChange={(e) => setReason(e.target.value)} rows={3} maxLength={1000} />
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === 'delete'}
        title={t('adminContent.announcements.deleteTitle')}
        description={t('adminContent.announcements.deleteHelp')}
        confirmLabel={t('adminContent.announcements.delete')}
        tone="danger"
        loading={action.isPending}
        onConfirm={() => run('delete')}
        onCancel={() => setDialog(null)}
      />
    </div>
  )
}

/** What advocates and clients will get, in English and Hindi, and how many people it reaches. */
function PreviewDialog({ uuid, onClose }: { uuid: string; onClose: () => void }) {
  const { t } = useTranslation()
  const [tab, setTab] = useState<'en' | 'hi'>('en')
  const query = useAnnouncementPreview(uuid, true)
  const item = query.data?.locales[tab]
  const label = t('adminContent.previewLanguage')

  return (
    <Dialog open title={t('adminContent.announcements.previewTitle')} closeLabel={t('ui.close')} onClose={onClose} size="lg">
      {!query.data ? (
        <QueryStates inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
      ) : (
        <div className="flex flex-col gap-4" data-testid="announcement-preview">
          <p className="flex items-center gap-2 text-sm text-muted-strong">
            <Users size={16} aria-hidden />
            {t('adminContent.announcements.audienceEstimate', { count: query.data.audience_estimate })}
          </p>
          <Tabs
            label={label}
            value={tab}
            onChange={setTab}
            items={[
              { value: 'en', label: t('adminContent.english') },
              { value: 'hi', label: t('adminContent.hindi') },
            ]}
          />
          {item ? (
            <TabPanel label={label} value={tab} className="flex flex-col gap-3">
              {tab === 'hi' && item.content_locale === 'en' ? (
                <Alert tone="warning" title={t('adminContent.noHindiTitle')}>
                  {t('adminContent.announcements.noHindi')}
                </Alert>
              ) : null}
              <div className="rounded-card border border-border bg-surface-muted p-4" lang={item.content_locale}>
                <p className="mb-2 flex flex-wrap items-center gap-2">
                  <Badge icon={Megaphone}>{item.type_label}</Badge>
                </p>
                <p className="mb-2 font-semibold break-words text-foreground">{item.title}</p>
                <PlainText text={item.body} />
              </div>
            </TabPanel>
          ) : null}
        </div>
      )}
    </Dialog>
  )
}
