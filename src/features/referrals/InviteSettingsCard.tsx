import { Gift } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ButtonLink, Card, CardBody, CardHeader } from '@/components/ui'
import { paths } from '@/routes/paths'
import type { ReferralPortal } from './types'

/** Settings card that opens the "Invite and earn" page (kept apart so the settings page does not load the whole page). */
export function InviteSettingsCard({ portal }: { portal: ReferralPortal }) {
  const { t } = useTranslation()
  return (
    <Card role="region" aria-labelledby="invite-settings-heading" data-testid="invite-settings-card">
      <CardHeader id="invite-settings-heading" title={t('platformReferrals.invite.title')} description={t('platformReferrals.invite.cardDescription')} />
      <CardBody className="flex flex-wrap gap-2">
        <ButtonLink to={paths[portal].invite} variant="secondary" icon={Gift}>
          {t('platformReferrals.invite.open')}
        </ButtonLink>
      </CardBody>
    </Card>
  )
}
