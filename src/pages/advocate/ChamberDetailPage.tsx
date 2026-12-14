import { ArrowLeft, ArrowRightLeft, Pencil, SearchX } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useParams, useSearchParams } from 'react-router'
import { Badge, Breadcrumbs, Button, ButtonLink, Card, EmptyState, PageHeader, TabPanel, Tabs } from '@/components/ui'
import { AuditPanel } from '@/features/chambers/AuditPanel'
import { ChamberInvitationsPanel } from '@/features/chambers/ChamberInvitationsPanel'
import { ChamberOverview } from '@/features/chambers/ChamberOverview'
import { RoleBadge } from '@/features/chambers/components'
import { MembersPanel } from '@/features/chambers/MembersPanel'
import { chamberCan } from '@/features/chambers/permissions'
import { useCurrentPractice, useSwitchPractice } from '@/features/chambers/practice'
import { useChamber } from '@/features/chambers/queries'
import { RolesPanel } from '@/features/chambers/RolesPanel'
import { QueryState } from '@/features/practice/components'
import { ApiError } from '@/lib/api/client'
import { paths } from '@/routes/paths'

type Tab = 'overview' | 'members' | 'invitations' | 'roles' | 'audit'

/** Advocate: one chamber. Tabs (in ?tab=) appear only with the permission they need. */
export function ChamberDetailPage() {
  const { uuid = '' } = useParams()
  const { t } = useTranslation()
  const query = useChamber(uuid)
  const { practice, practices } = useCurrentPractice()
  const switchTo = useSwitchPractice()
  const [params, setParams] = useSearchParams()
  const chamber = query.data?.chamber
  const crumbs = [
    { label: t('nav.dashboard'), to: paths.advocate.root },
    { label: t('chambers.title'), to: paths.advocate.chambers },
  ]

  if (!chamber) {
    if (query.error instanceof ApiError && query.error.status === 404) {
      return (
        <div className="flex flex-col gap-6" data-testid="chamber-detail">
          <Breadcrumbs items={crumbs} />
          <Card>
            <EmptyState
              icon={SearchX}
              tone="neutral"
              title={t('ui.notFound.title')}
              description={t('chambers.notFound')}
              action={
                <ButtonLink to={paths.advocate.chambers} variant="secondary" icon={ArrowLeft}>
                  {t('chambers.title')}
                </ButtonLink>
              }
            />
          </Card>
        </div>
      )
    }
    return <QueryState skeleton="detail" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
  }

  const can = (permission: Parameters<typeof chamberCan>[1]) => chamberCan(chamber, permission)
  const available: Tab[] = [
    'overview',
    'members',
    ...(can('members.invite') ? (['invitations'] as Tab[]) : []),
    'roles',
    ...(can('audit.view') ? (['audit'] as Tab[]) : []),
  ]
  const requested = params.get('tab') as Tab | null
  const tab: Tab = requested && available.includes(requested) ? requested : 'overview'
  const setTab = (value: Tab) =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value === 'overview') next.delete('tab')
        else next.set('tab', value)
        return next
      },
      { replace: true },
    )
  const tabsLabel = t('chambers.tabs.label')
  const isCurrent = practice?.uuid === chamber.uuid
  const canSwitch = !isCurrent && practices.some((p) => p.uuid === chamber.uuid)

  return (
    <div className="flex flex-col gap-6" data-testid="chamber-detail">
      <PageHeader
        breadcrumbs={crumbs}
        title={chamber.name}
        meta={
          <>
            <RoleBadge role={chamber.role} />
            <span>{t('chambers.membersCount', { count: chamber.counts.members })}</span>
            {isCurrent ? <Badge tone="success">{t('chambers.current')}</Badge> : null}
          </>
        }
        actions={
          canSwitch || can('members.manage') ? (
            <>
              {canSwitch ? (
                <Button icon={ArrowRightLeft} onClick={() => switchTo(chamber.uuid)} title={t('chambers.workHereHint')}>
                  {t('chambers.workHere')}
                </Button>
              ) : null}
              {can('members.manage') ? (
                <ButtonLink to={paths.advocate.editChamber(chamber.uuid)} variant="secondary" icon={Pencil}>
                  {t('practice.edit')}
                </ButtonLink>
              ) : null}
            </>
          ) : undefined
        }
      />

      <Tabs
        label={tabsLabel}
        value={tab}
        onChange={setTab}
        items={available.map((value) => ({
          value,
          label: t(`chambers.tabs.${value}`),
          count: value === 'members' ? chamber.counts.members : value === 'invitations' ? chamber.counts.pending_invitations : undefined,
        }))}
      />

      <TabPanel label={tabsLabel} value={tab}>
        {tab === 'overview' ? <ChamberOverview chamber={chamber} /> : null}
        {tab === 'members' ? <MembersPanel chamber={chamber} /> : null}
        {tab === 'invitations' ? <ChamberInvitationsPanel chamber={chamber} /> : null}
        {tab === 'roles' ? <RolesPanel chamber={chamber} /> : null}
        {tab === 'audit' ? <AuditPanel chamber={chamber} /> : null}
      </TabPanel>
    </div>
  )
}
