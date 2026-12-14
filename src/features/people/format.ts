import { useTranslation } from 'react-i18next'

/** Readable name of a verification document kind (unknown kinds show as they are). */
export function useDocumentKindLabel() {
  const { t, i18n } = useTranslation()
  return (kind: string) => (i18n.exists(`peopleAccount.documentKinds.${kind}`) ? t(`peopleAccount.documentKinds.${kind}`) : kind)
}
