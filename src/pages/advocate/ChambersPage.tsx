import { ChevronRight, Landmark, Plus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { Badge, ButtonLink, Card, CardHeader, EmptyState, PageHeader } from '@/components/ui'
import { RoleBadge } from '@/features/chambers/components'
import { InvitationsInbox } from '@/features/chambers/InvitationsInbox'
import { useCurrentPractice } from '@/features/chambers/practice'
import { usePractices } from '@/features/chambers/queries'
import { QueryState } from '@/features/practice/components'
import { paths } from '@/routes/paths'

/** Advocate: invitations for me, the chambers I belong to, and "Create chamber". */
export function ChambersPage() {
  const { t } = useTranslation()
  const query = usePractices()
  const { practice: current } = useCurrentPractice()
  const chambers = (query.data?.items ?? []).filter((item) => item.type === 'chamber')

  return (
    <div className="flex flex-col gap-6" data-testid="chambers-page">
      <PageHeader
        title={t('chambers.title')}
        description={t('chambers.description')}
        actions={
          <ButtonLink to={paths.advocate.newChamber} icon={Plus}>
            {t('chambers.create')}
          </ButtonLink>
        }
      />

      <InvitationsInbox />

      <Card role="region" aria-labelledby="my-chambers-heading" data-testid="my-chambers">
        <CardHeader id="my-chambers-heading" title={t('chambers.mine.title')} description={t('chambers.mine.description')} />
        {!query.data ? (
          <div className="p-5 sm:p-6">
            <QueryState inline isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
          </div>
        ) : chambers.length === 0 ? (
          <EmptyState
            icon={Landmark}
            title={t('chambers.mine.emptyTitle')}
            description={t('chambers.mine.empty')}
            as="h3"
            action={
              <ButtonLink to={paths.advocate.newChamber} variant="secondary" icon={Plus}>
                {t('chambers.create')}
              </ButtonLink>
            }
          />
        ) : (
          <ul className="mt-4 grid grid-cols-1 gap-4 p-5 pt-0 sm:p-6 sm:pt-0 md:grid-cols-2 xl:grid-cols-3" aria-label={t('chambers.mine.title')}>
            {chambers.map((chamber) => (
              <li key={chamber.uuid} className="min-w-0">
                <Link
                  to={paths.advocate.chamber(chamber.uuid)}
                  className="flex h-full items-center gap-3 rounded-card border border-border p-4 transition-colors hover:border-primary hover:bg-primary-soft focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
                  data-testid="chamber-card"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold text-foreground">{chamber.name}</span>
                    <span className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                      <RoleBadge role={chamber.role} />
                      <span>{t('chambers.membersCount', { count: chamber.members })}</span>
                      {current?.uuid === chamber.uuid ? <Badge tone="success">{t('chambers.current')}</Badge> : null}
                    </span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 text-muted" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
