import { useTranslation } from 'react-i18next'
import { Select } from '@/components/ui'
import { useCases } from '@/features/practice/queries'

/** Chooses one of the practice's active cases (or none) for a referral. */
export function CasePicker({ value, onChange, error, label }: { value: string; onChange: (uuid: string) => void; error?: string; label: string }) {
  const { t } = useTranslation()
  const cases = useCases({ state: 'active', sort: 'title', per_page: 50 })
  const items = cases.data?.items ?? []

  return (
    <Select label={label} value={value} disabled={cases.isPending} error={error} onChange={(event) => onChange(event.target.value)}>
      <option value="">{t('referrals.form.noCase')}</option>
      {items.map((item) => (
        <option key={item.uuid} value={item.uuid}>
          {item.case_number ? `${item.title} · ${item.case_number}` : item.title}
        </option>
      ))}
    </Select>
  )
}
