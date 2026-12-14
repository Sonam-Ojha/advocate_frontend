import { ArrowRight, Briefcase, ShieldCheck, UserRound, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { ButtonLink, Card, IconTile, type Tone } from '@/components/ui'
import { useBranding } from '@/features/branding/context'
import { SystemStatus } from '@/features/system/SystemStatus'
import { paths } from '@/routes/paths'

interface PortalLink {
  to: string
  titleKey: string
  descriptionKey: string
  icon: LucideIcon
  tone: Tone
}

const portalLinks: PortalLink[] = [
  { to: paths.advocate.root, titleKey: 'portal.advocate', descriptionKey: 'home.advocateDescription', icon: Briefcase, tone: 'primary' },
  { to: paths.clientApp, titleKey: 'portal.client', descriptionKey: 'home.clientDescription', icon: UserRound, tone: 'success' },
  { to: paths.admin.root, titleKey: 'portal.admin', descriptionKey: 'home.adminDescription', icon: ShieldCheck, tone: 'accent' },
]

export function HomePage() {
  const { t } = useTranslation()
  const { appName, companyName } = useBranding()

  return (
    <div className="flex flex-col gap-10">
      <section className="max-w-3xl">
        <p className="text-sm font-semibold text-primary">
          {t('app.tagline')} · {t('app.poweredBy', { company: companyName })}
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-tight text-foreground sm:text-5xl">{t('home.title', { appName })}</h1>
        <p className="mt-4 text-base leading-7 text-muted-strong">{t('home.intro')}</p>
      </section>

      <section aria-labelledby="portals">
        <h2 id="portals" className="mb-4 text-lg font-semibold text-foreground">
          {t('home.portalsHeading')}
        </h2>
        <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {portalLinks.map((link) => (
            <li key={link.to}>
              <Card className="flex h-full flex-col gap-4 p-6">
                <IconTile icon={link.icon} tone={link.tone} />
                <div className="flex-1">
                  <h3 className="font-semibold text-foreground">{t(link.titleKey)}</h3>
                  <p className="mt-1 text-sm text-muted">{t(link.descriptionKey)}</p>
                </div>
                <ButtonLink to={link.to} variant="secondary" size="sm" iconRight={ArrowRight} className="self-start">
                  {t('home.openPortal')}
                  <span className="sr-only">: {t(link.titleKey)}</span>
                </ButtonLink>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      <SystemStatus />
    </div>
  )
}
