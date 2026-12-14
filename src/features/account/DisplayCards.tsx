import { Ban, Monitor, Moon, Sun } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { useChangeLanguage } from './useChangeLanguage'
import { Alert, Button, Card, CardBody, CardHeader, Checkbox, SegmentedControl, Select, SkeletonRows } from '@/components/ui'
import { errorText } from '@/features/chat/format'
import { useBlock, useBlocks, useChatSettings, useSaveChatSettings } from '@/features/chat/queries'
import type { LastSeenVisibility } from '@/features/chat/types'
import { SUPPORTED_LOCALES } from '@/config/locales'
import { useAppearance } from '@/features/preferences/appearance'
import { FONT_SIZES, type FontSize } from '@/lib/fontSize'
import { THEMES, type ThemePreference } from '@/lib/theme'

const themeIcons = { system: Monitor, light: Sun, dark: Moon } as const

/**
 * Appearance (Phase 15, D1/D2): theme (system / light / dark), reading size and language. Applied at once on this
 * device and, when signed in, saved to the account so other devices follow.
 */
export function FontSizeCard() {
  const { t, i18n } = useTranslation()
  const appearance = useAppearance()
  const changeLanguage = useChangeLanguage()
  return (
    <Card role="region" aria-labelledby="font-size-heading" id="appearance">
      <CardHeader id="font-size-heading" title={t('appearance.title')} description={t('appearance.description')} />
      <CardBody className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-foreground">{t('appearance.theme')}</p>
          <SegmentedControl<ThemePreference>
            label={t('appearance.theme')}
            value={appearance.theme}
            onChange={appearance.setTheme}
            options={THEMES.map((value) => ({ value, label: t(`appearance.themes.${value}`), icon: themeIcons[value] }))}
          />
          <p className="text-xs text-muted">{t('appearance.themeHint')}</p>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-foreground">{t('fontSize.title')}</p>
          <SegmentedControl<FontSize>
            label={t('fontSize.title')}
            value={appearance.fontSize}
            onChange={appearance.setFontSize}
            options={FONT_SIZES.map((value) => ({ value, label: t(`fontSize.sizes.${value}`) }))}
          />
          <p className="text-sm text-muted">{t('fontSize.preview')}</p>
        </div>
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-foreground">{t('appearance.language')}</p>
          <SegmentedControl<string>
            label={t('appearance.language')}
            value={i18n.resolvedLanguage ?? 'en'}
            onChange={changeLanguage}
            options={SUPPORTED_LOCALES.map((locale) => ({ value: locale.code, label: locale.nativeName }))}
          />
          <p className="text-xs text-muted">{t('appearance.languageHintSaved')}</p>
        </div>
      </CardBody>
    </Card>
  )
}

/** Chat privacy (advocates and clients): last seen, read receipts and blocked people. */
export function ChatPrivacyCard() {
  const { t } = useTranslation()
  const settings = useChatSettings()
  const save = useSaveChatSettings()
  const blocks = useBlocks()
  const block = useBlock()
  const data = settings.data
  return (
    <Card role="region" aria-labelledby="chat-privacy-heading">
      <CardHeader id="chat-privacy-heading" title={t('chat.privacy.title')} description={t('chat.privacy.description')} />
      <CardBody className="flex flex-col gap-4">
        {!data ? (
          <SkeletonRows rows={2} label={t('chat.loading')} avatar={false} />
        ) : (
          <>
            <Select
              label={t('chat.privacy.lastSeen')}
              value={data.last_seen_visibility}
              onChange={(event) => save.mutate({ last_seen_visibility: event.target.value as LastSeenVisibility })}
            >
              {(['everyone', 'contacts', 'nobody'] as LastSeenVisibility[]).map((value) => (
                <option key={value} value={value}>
                  {t(`chat.privacy.visibility.${value}`)}
                </option>
              ))}
            </Select>
            <div className="flex flex-col gap-1">
              <Checkbox label={t('chat.privacy.readReceipts')} checked={data.read_receipts} onChange={(event) => save.mutate({ read_receipts: event.target.checked })} />
              <p className="pl-6 text-xs text-muted">{t('chat.privacy.readReceiptsHint')}</p>
            </div>
          </>
        )}
        {errorText(save.error ?? block.error, t) ? (
          <Alert tone="danger" role="alert">
            {errorText(save.error ?? block.error, t)}
          </Alert>
        ) : null}
        <div className="flex flex-col gap-2 border-t border-border pt-4">
          <h3 className="text-sm font-semibold text-foreground">{t('chat.privacy.blocked')}</h3>
          {(blocks.data?.items ?? []).length === 0 ? (
            <p className="text-sm text-muted">{t('chat.privacy.noBlocked')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-border">
              {(blocks.data?.items ?? []).map((person) => (
                <li key={person.uuid} className="flex flex-wrap items-center gap-3 py-2">
                  <Ban size={16} aria-hidden className="text-muted" />
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">{person.name}</span>
                  <Button size="sm" variant="secondary" loading={block.isPending && block.variables?.user === person.uuid} onClick={() => block.mutate({ user: person.uuid, blocked: false })}>
                    {t('chat.settings.unblock')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardBody>
    </Card>
  )
}
