import { Check, Minus } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Badge, Card, CardBody, CardHeader, EmptyState, QueryStates } from '@/components/ui'
import { useFeatureMatrix } from './queries'
import type { FeatureMatrix } from './types'

/**
 * Feature availability by plan (Phase 18, D8), read-only: which plan features each active plan includes (edited in the plan builder) and
 * the plan overrides of the feature switches (edited in feature control). Nothing is decided here; both rules already apply.
 */
export function FeatureMatrixPanel() {
  const { t } = useTranslation()
  const query = useFeatureMatrix()
  return (
    <Card role="region" aria-labelledby="feature-matrix" data-testid="feature-matrix">
      <CardHeader id="feature-matrix" title={t('adminControl.matrix.title')} description={t('adminControl.matrix.description')} />
      <CardBody>
        {query.data ? (
          query.data.plans.length === 0 ? (
            <EmptyState icon={Minus} title={t('adminControl.matrix.noPlans')} />
          ) : (
            <MatrixTable data={query.data} />
          )
        ) : (
          <QueryStates inline skeleton="table" isPending={query.isPending} isError={query.isError} error={query.error} onRetry={() => void query.refetch()} />
        )}
      </CardBody>
    </Card>
  )
}

function MatrixTable({ data }: { data: FeatureMatrix }) {
  const { t } = useTranslation()
  const m = 'adminControl.matrix'
  const head = 'px-3 py-2 text-left text-xs font-semibold text-muted'
  const cell = 'px-3 py-2 align-top text-sm'

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-max border-collapse">
        <caption className="sr-only">{t(`${m}.caption`)}</caption>
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className={head} />
            {data.switches.length > 0 ? (
              <th scope="col" className={head}>
                {t(`${m}.global`)}
              </th>
            ) : null}
            {data.plans.map((plan) => (
              <th key={plan.uuid} scope="col" className={head}>
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="colgroup" colSpan={data.plans.length + 2} className="bg-background px-3 py-2 text-left text-xs font-semibold tracking-wide text-muted uppercase">
              {t(`${m}.entitlements`)}
            </th>
          </tr>
          {data.entitlements.map((key) => (
            <tr key={`e-${key}`} className="border-b border-border">
              <th scope="row" className={`${cell} text-left font-medium text-foreground`}>
                {t(`adminSubscriptions.features.${key}`, { defaultValue: key })}
              </th>
              {data.switches.length > 0 ? <td className={cell} /> : null}
              {data.plans.map((plan) => {
                const included = plan.entitlements.includes(key)
                return (
                  <td key={plan.uuid} className={cell}>
                    {included ? <Check size={16} className="text-success-strong" aria-label={t(`${m}.included`)} /> : <Minus size={16} className="text-muted" aria-label={t(`${m}.notIncluded`)} />}
                  </td>
                )
              })}
            </tr>
          ))}
          {data.switches.length > 0 ? (
            <tr>
              <th scope="colgroup" colSpan={data.plans.length + 2} className="bg-background px-3 py-2 text-left text-xs font-semibold tracking-wide text-muted uppercase">
                {t(`${m}.switches`)}
              </th>
            </tr>
          ) : null}
          {data.switches.map((key) => (
            <tr key={`s-${key}`} className="border-b border-border">
              <th scope="row" className={`${cell} text-left font-medium text-foreground`}>
                {t(`adminFeatures.names.${key}`, { defaultValue: key })}
              </th>
              <td className={cell}>
                <Badge tone={data.global[key] ? 'success' : 'neutral'}>{data.global[key] ? t('adminControl.common.on') : t('adminControl.common.off')}</Badge>
              </td>
              {data.plans.map((plan) => {
                const override = plan.switch_overrides[key]
                return (
                  <td key={plan.uuid} className={cell}>
                    {override === undefined ? (
                      <span className="text-xs text-muted">{t(`${m}.followsGlobal`)}</span>
                    ) : (
                      <Badge tone={override ? 'success' : 'warning'}>{override ? t(`${m}.overrideOn`) : t(`${m}.overrideOff`)}</Badge>
                    )}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
