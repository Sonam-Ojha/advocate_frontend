import { Handshake, Lock, Mail, MapPin, Phone, UserX } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { Alert, Badge, ButtonLink, Card, CardBody, CardHeader, EmptyState, PageHeader } from '@/components/ui'
import { AdvocateAvatar, AvailabilityBadge, ConnectionControls, VerifiedBadge } from '@/features/network/components'
import { advocateFacts } from '@/features/network/format'
import { useAdvocate } from '@/features/network/queries'
import type { AdvocateDetail, ContactVisibility } from '@/features/network/types'
import { QueryState } from '@/features/practice/components'
import { requestError } from '@/features/tasks/errors'
import { ApiError } from '@/lib/api/client'
import { paths } from '@/routes/paths'

/** An advocate's professional profile as another advocate sees it. */
export function NetworkAdvocatePage() {
  const { t } = useTranslation()
  const { uuid = '' } = useParams()
  const query = useAdvocate(uuid)

  return (
    <div className="flex flex-col gap-6" data-testid="network-advocate">
      <PageHeader
        breadcrumbs={[{ label: t('network.title'), to: paths.advocate.network() }]}
        title={query.data?.name ?? t('network.advocate.title')}
        description={query.data?.headline ?? undefined}
      />
      {!query.data ? (
        query.error instanceof ApiError && query.error.status === 404 ? (
          <Card>
            <EmptyState icon={UserX} tone="neutral" title={t('network.advocate.notFoundTitle')} description={t('network.advocate.notFound')} />
          </Card>
        ) : (
          <QueryState isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} skeleton="detail" />
        )
      ) : (
        <Profile advocate={query.data} />
      )}
    </div>
  )
}

function Chips({ title, items, tone = 'neutral' }: { title: string; items: string[]; tone?: 'neutral' | 'primary' }) {
  if (items.length === 0) return null
  return (
    <div>
      <h3 className="text-sm font-semibold text-foreground">{title}</h3>
      <ul className="mt-2 flex flex-wrap gap-2">
        {items.map((item) => (
          <li key={item}>
            <Badge tone={tone}>{item}</Badge>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Profile({ advocate }: { advocate: AdvocateDetail }) {
  const { t } = useTranslation()
  const [notice, setNotice] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const own = advocate.connection.state === 'self'
  const connected = advocate.connection.state === 'connected'
  const facts = advocateFacts(advocate, t)

  const contactLine = (icon: typeof Phone, label: string, value: string | null, visibility: ContactVisibility) => {
    const Icon = icon
    return (
      <li className="flex items-start gap-3 text-sm">
        <Icon size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
        <span className="min-w-0">
          <span className="block text-xs text-muted">{label}</span>
          {value ? (
            <span className="block font-medium break-words text-foreground">{value}</span>
          ) : (
            <span className="flex items-center gap-1 text-muted" data-testid="contact-hidden">
              <Lock size={14} aria-hidden />
              {t(visibility === 'connections' && !connected && !own ? 'network.advocate.contactConnections' : 'network.advocate.contactHidden')}
            </span>
          )}
        </span>
      </li>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
      <div className="flex flex-col gap-6 xl:col-span-2">
        {notice ? (
          <Alert tone={notice.tone} role={notice.tone === 'danger' ? 'alert' : 'status'}>
            {notice.text}
          </Alert>
        ) : null}
        <Card>
          <CardBody className="flex flex-col gap-5">
            <div className="flex flex-wrap items-start gap-4">
              <AdvocateAvatar advocate={advocate} size="lg" />
              <div className="min-w-0 basis-full sm:flex-1 sm:basis-0">
                <div className="flex flex-wrap items-center gap-2">
                  <VerifiedBadge advocate={advocate} />
                  <AvailabilityBadge availability={advocate.availability} />
                  {connected ? <Badge tone="primary">{t('network.state.connected')}</Badge> : null}
                </div>
                {facts ? (
                  <p className="mt-2 flex items-center gap-1 text-sm text-muted">
                    <MapPin size={16} aria-hidden />
                    {facts}
                  </p>
                ) : null}
                {advocate.availability_note ? <p className="mt-1 text-sm text-foreground">{advocate.availability_note}</p> : null}
                {advocate.verification.verified ? null : <p className="mt-2 text-xs text-muted">{t('network.advocate.notVerified')}</p>}
              </div>
              {own ? (
                <ButtonLink to={paths.advocate.networkProfile} variant="secondary">
                  {t('network.advocate.editOwn')}
                </ButtonLink>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <ConnectionControls
                    advocate={advocate}
                    onDone={(text) => setNotice({ tone: 'success', text })}
                    onError={(error) => setNotice({ tone: 'danger', text: requestError(error, t) ?? t('practice.saveError') })}
                  />
                  <ButtonLink to={paths.advocate.newReferral({ advocate: advocate.uuid })} variant="secondary" icon={Handshake}>
                    {t('network.advocate.refer')}
                  </ButtonLink>
                </div>
              )}
            </div>
            {advocate.about ? <p className="text-sm break-words whitespace-pre-line text-foreground">{advocate.about}</p> : null}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={t('network.profile.sectionPractice')} />
          <CardBody className="flex flex-col gap-5">
            <Chips title={t('network.profile.practiceAreas')} items={advocate.practice_areas.map((area) => t(`practice.category.${area}`))} tone="primary" />
            <Chips title={t('network.profile.courts')} items={advocate.courts} />
            <Chips title={t('network.profile.qualifications')} items={advocate.qualifications} />
            <Chips title={t('network.profile.languages')} items={advocate.languages} />
            {advocate.practice_areas.length + advocate.courts.length + advocate.qualifications.length + advocate.languages.length === 0 ? (
              <p className="text-sm text-muted">{t('network.advocate.noDetails')}</p>
            ) : null}
          </CardBody>
        </Card>
      </div>

      <Card className="self-start" data-testid="advocate-contact">
        <CardHeader title={t('network.profile.sectionContact')} description={t('network.advocate.contactHint')} />
        <CardBody>
          <ul className="flex flex-col gap-4">
            {contactLine(Phone, t('network.profile.phone'), advocate.contact.phone, advocate.contact.phone_visibility)}
            {contactLine(Mail, t('network.profile.email'), advocate.contact.email, advocate.contact.email_visibility)}
            {advocate.office_address ? (
              <li className="flex items-start gap-3 text-sm">
                <MapPin size={18} className="mt-0.5 shrink-0 text-muted" aria-hidden />
                <span className="min-w-0">
                  <span className="block text-xs text-muted">{t('network.profile.officeAddress')}</span>
                  <span className="block break-words whitespace-pre-line text-foreground">{advocate.office_address}</span>
                </span>
              </li>
            ) : null}
          </ul>
        </CardBody>
      </Card>
    </div>
  )
}
