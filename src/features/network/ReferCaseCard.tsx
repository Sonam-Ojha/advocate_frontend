import { Handshake } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ButtonLink, Card, CardBody, CardHeader } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { paths } from '@/routes/paths'

/** Case page: refer the case to another advocate (Phase 13). Hidden without `cases.manage` or on an archived case. */
export function ReferCaseCard({ caseUuid, archived }: { caseUuid: string; archived: boolean }) {
  const { t } = useTranslation()
  const { can } = useCurrentPractice()
  if (!can('cases.manage') || archived) return null

  return (
    <Card data-testid="case-referral">
      <CardHeader title={t('referrals.caseCard.title')} />
      <CardBody className="flex flex-col items-stretch gap-2">
        <ButtonLink to={paths.advocate.newReferral({ caseUuid })} variant="secondary" icon={Handshake}>
          {t('referrals.caseCard.refer')}
        </ButtonLink>
        <p className="text-xs text-muted">{t('referrals.caseCard.referHint')}</p>
      </CardBody>
    </Card>
  )
}
