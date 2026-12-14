import { FilePlus2, HandCoins, Handshake, Receipt } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ButtonLink, Card, CardBody, CardHeader } from '@/components/ui'
import { useCurrentPractice } from '@/features/chambers/practice'
import { paths } from '@/routes/paths'

/**
 * Case page: fees of this case and referring the case to another advocate (Phase 13).
 * Hidden entirely when the member may use neither; the server checks every request anyway.
 */
export function CaseMoneyCard({ caseUuid, archived }: { caseUuid: string; archived: boolean }) {
  const { t } = useTranslation()
  const { can } = useCurrentPractice()
  const view = can('finances.view')
  const refer = can('cases.manage') && !archived
  if (!view && !refer) return null

  return (
    <Card data-testid="case-money">
      <CardHeader title={t('finance.caseCard.title')} description={t('finance.caseCard.description')} />
      <CardBody className="flex flex-col items-stretch gap-2">
        {view ? (
          <ButtonLink to={paths.advocate.feesOf({ caseUuid })} variant="secondary" icon={Receipt}>
            {t('finance.caseCard.fees')}
          </ButtonLink>
        ) : null}
        {refer ? (
          <ButtonLink to={paths.advocate.newReferral({ caseUuid })} variant="secondary" icon={Handshake}>
            {t('finance.caseCard.refer')}
          </ButtonLink>
        ) : null}
        {refer ? <p className="text-xs text-muted">{t('finance.caseCard.referHint')}</p> : null}
      </CardBody>
    </Card>
  )
}

/** Client page: this client's fees, a new fee and an advance payment. */
export function ClientMoneyCard({ clientUuid, archived }: { clientUuid: string; archived: boolean }) {
  const { t } = useTranslation()
  const { can } = useCurrentPractice()
  if (!can('finances.view')) return null
  const manage = can('finances.manage') && !archived

  return (
    <Card data-testid="client-money">
      <CardHeader title={t('finance.clientCard.title')} description={t('finance.clientCard.description')} />
      <CardBody className="flex flex-col items-stretch gap-2">
        <ButtonLink to={paths.advocate.feesOf({ client: clientUuid })} variant="secondary" icon={Receipt}>
          {t('finance.clientCard.fees')}
        </ButtonLink>
        {manage ? (
          <>
            <ButtonLink to={paths.advocate.newFee({ client: clientUuid })} variant="secondary" icon={FilePlus2}>
              {t('finance.fees.add')}
            </ButtonLink>
            <ButtonLink to={paths.advocate.newPayment({ client: clientUuid })} variant="secondary" icon={HandCoins}>
              {t('finance.payments.addAdvance')}
            </ButtonLink>
          </>
        ) : null}
      </CardBody>
    </Card>
  )
}
