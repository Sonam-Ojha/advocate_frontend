import {
  ArrowRight,
  BellRing,
  Bot,
  Briefcase,
  CalendarClock,
  FileText,
  Gavel,
  Languages,
  ListChecks,
  LockKeyhole,
  LogIn,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { ButtonLink, Card, IconTile, type Tone } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { homeFor } from '@/features/auth/types'
import { useBranding } from '@/features/branding/context'
import { SystemStatus } from '@/features/system/SystemStatus'
import { cn } from '@/lib/cn'
import { paths } from '@/routes/paths'

type FeatureKey = 'cases' | 'hearings' | 'documents' | 'fees' | 'courts' | 'ai'

const FEATURES: { key: FeatureKey; icon: LucideIcon; tone: Tone }[] = [
  { key: 'cases', icon: Briefcase, tone: 'primary' },
  { key: 'hearings', icon: CalendarClock, tone: 'warning' },
  { key: 'documents', icon: FileText, tone: 'accent' },
  { key: 'fees', icon: Wallet, tone: 'success' },
  { key: 'courts', icon: Gavel, tone: 'danger' },
  { key: 'ai', icon: Bot, tone: 'primary' },
]

const TRUST: { key: 'languages' | 'otp' | 'private'; icon: LucideIcon }[] = [
  { key: 'languages', icon: Languages },
  { key: 'otp', icon: Smartphone },
  { key: 'private', icon: LockKeyhole },
]

/** The preview's tiles: icons and labels only, never made-up figures. */
const PREVIEW_TILES: { key: 'cases' | 'hearings' | 'tasks' | 'documents'; icon: LucideIcon; tile: string; soft: string }[] = [
  { key: 'cases', icon: Briefcase, tile: 'bg-primary', soft: 'bg-primary-soft' },
  { key: 'hearings', icon: CalendarClock, tile: 'bg-warning', soft: 'bg-warning-soft' },
  { key: 'tasks', icon: ListChecks, tile: 'bg-accent', soft: 'bg-accent-soft' },
  { key: 'documents', icon: FileText, tile: 'bg-success', soft: 'bg-success-soft' },
]

/** Soft glow behind the hero, from theme variables only (no raw colours). */
const HERO_GLOW: CSSProperties = {
  backgroundImage: [
    'radial-gradient(30rem 22rem at 85% 30%, color-mix(in srgb, var(--color-primary) 22%, transparent), transparent 70%)',
    'radial-gradient(24rem 18rem at 60% 90%, color-mix(in srgb, var(--color-secondary) 18%, transparent), transparent 70%)',
  ].join(', '),
}

const CTA_GLOW: CSSProperties = {
  backgroundImage: [
    'radial-gradient(28rem 18rem at 0% 0%, color-mix(in srgb, var(--color-primary) 60%, transparent), transparent 70%)',
    'radial-gradient(24rem 18rem at 100% 100%, color-mix(in srgb, var(--color-secondary) 45%, transparent), transparent 70%)',
  ].join(', '),
}

export function HomePage() {
  const { t } = useTranslation()
  const { appName, companyName } = useBranding()
  const { user } = useAuth()

  return (
    <div className="flex flex-col gap-20 md:gap-24">
      {/* Hero */}
      <section className="relative grid items-center gap-12 lg:grid-cols-12">
        <div aria-hidden className="pointer-events-none absolute -inset-x-20 -inset-y-16 -z-10" style={HERO_GLOW} />
        <div className="flex flex-col items-start lg:col-span-7">
          <span className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3 py-1 text-xs font-semibold text-primary shadow-card">
            <Sparkles size={14} aria-hidden />
            {t('app.tagline')} · {t('app.poweredBy', { company: companyName })}
          </span>
          <h1 className="mt-6 bg-linear-to-r from-primary via-accent-strong to-secondary bg-clip-text pb-1 text-5xl font-extrabold tracking-tight text-transparent sm:text-6xl">
            {t('home.title', { appName })}
          </h1>
          <p className="mt-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{t('home.headline')}</p>
          <p className="mt-4 max-w-xl text-base leading-7 text-muted-strong sm:text-lg sm:leading-8">{t('home.intro')}</p>

          <div className="mt-8 flex flex-wrap gap-3">
            {user ? (
              <ButtonLink to={homeFor(user)} size="lg" iconRight={ArrowRight}>
                {t('nav.openPortal')}
              </ButtonLink>
            ) : (
              <>
                <ButtonLink to={paths.register} size="lg" icon={UserPlus}>
                  {t('home.ctaRegister')}
                </ButtonLink>
                <ButtonLink to={paths.login} size="lg" variant="secondary" icon={LogIn}>
                  {t('nav.signIn')}
                </ButtonLink>
              </>
            )}
          </div>

          <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-3" aria-label={t('home.trustLabel')}>
            {TRUST.map(({ key, icon: Icon }) => (
              <li key={key} className="inline-flex items-center gap-2 text-sm text-muted-strong">
                <Icon size={16} aria-hidden className="text-success" />
                {t(`home.trust.${key}`)}
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-5">
          <HeroPreview />
        </div>
      </section>

      {/* Features */}
      <section aria-labelledby="features" className="flex flex-col gap-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold tracking-wide text-primary uppercase">{t('home.featuresEyebrow')}</p>
          <h2 id="features" className="mt-2 text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
            {t('home.featuresHeading')}
          </h2>
        </div>
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ key, icon, tone }) => (
            <li key={key}>
              <Card className="group flex h-full flex-col gap-4 p-6 transition-all duration-200 hover:-translate-y-1 hover:shadow-raised">
                <IconTile icon={icon} tone={tone} size="lg" className="rounded-xl transition-transform group-hover:scale-105" />
                <div>
                  <h3 className="text-lg font-semibold text-foreground">{t(`home.features.${key}.title`)}</h3>
                  <p className="mt-1.5 text-sm leading-6 text-muted">{t(`home.features.${key}.body`)}</p>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      </section>

      {/* Call to action */}
      <section className="relative overflow-hidden rounded-3xl bg-sidebar px-6 py-12 sm:px-12 sm:py-14" aria-labelledby="cta">
        <div aria-hidden className="pointer-events-none absolute inset-0" style={CTA_GLOW} />
        <div className="relative flex flex-col items-start justify-between gap-8 md:flex-row md:items-center">
          <div className="max-w-xl">
            <h2 id="cta" className="text-3xl font-bold tracking-tight text-sidebar-active-foreground sm:text-4xl">
              {t('home.ctaHeading')}
            </h2>
            <p className="mt-3 text-base leading-7 text-sidebar-foreground">{t('home.ctaBody')}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            <ButtonLink to={user ? homeFor(user) : paths.register} size="lg" iconRight={ArrowRight}>
              {user ? t('nav.openPortal') : t('home.ctaRegister')}
            </ButtonLink>
          </div>
        </div>
        <Link
          to={paths.admin.root}
          className="relative mt-8 inline-flex items-center gap-2 text-sm font-medium text-sidebar-muted transition-colors hover:text-sidebar-active-foreground"
        >
          <ShieldCheck size={16} aria-hidden />
          {t('home.adminLink')}
        </Link>
      </section>

      <SystemStatus />
    </div>
  )
}

/** A decorative look at the advocate dashboard: four coloured tiles and placeholder rows, no invented numbers or names. */
function HeroPreview() {
  const { t } = useTranslation()
  return (
    <div aria-hidden className="relative mx-auto w-full max-w-md lg:max-w-none">
      <div className="absolute -top-6 -right-4 size-28 rounded-full bg-secondary/25 blur-2xl" />
      <div className="absolute -bottom-8 -left-6 size-32 rounded-full bg-primary/20 blur-2xl" />

      <div className="relative rotate-1 rounded-3xl border border-border bg-surface p-5 shadow-raised transition-transform duration-300 hover:rotate-0 sm:p-6">
        <div className="flex items-center justify-between">
          <div className="flex flex-col gap-2">
            <span className="h-3 w-28 rounded-full bg-foreground/80" />
            <span className="h-2.5 w-40 rounded-full bg-border" />
          </div>
          <span className="inline-flex size-9 items-center justify-center rounded-full bg-primary-soft text-primary">
            <BellRing size={16} />
          </span>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3">
          {PREVIEW_TILES.map(({ key, icon: Icon, tile, soft }) => (
            <div key={key} className={cn('relative overflow-hidden rounded-2xl p-4', soft)}>
              <span className={cn('absolute -top-6 -right-6 size-16 rounded-full opacity-20', tile)} />
              <span className={cn('inline-flex size-9 items-center justify-center rounded-xl text-primary-foreground shadow-card', tile)}>
                <Icon size={18} />
              </span>
              <span className="mt-3 block text-sm font-semibold text-foreground">{t(`home.preview.${key}`)}</span>
              <span className="mt-1.5 block h-2 w-16 rounded-full bg-foreground/10" />
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-col gap-2.5">
          {[0, 1].map((row) => (
            <div key={row} className="flex items-center gap-3 rounded-2xl border border-border p-3">
              <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-warning-soft text-warning-strong">
                <CalendarClock size={16} />
              </span>
              <span className="flex flex-1 flex-col gap-1.5">
                <span className={cn('h-2.5 rounded-full bg-foreground/70', row === 0 ? 'w-3/4' : 'w-2/3')} />
                <span className={cn('h-2 rounded-full bg-border', row === 0 ? 'w-1/2' : 'w-2/5')} />
              </span>
              <span className="h-5 w-12 rounded-full bg-success-soft" />
            </div>
          ))}
        </div>
      </div>

      <div className="absolute -bottom-5 -left-3 hidden items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 shadow-raised sm:flex">
        <span className="inline-flex size-9 items-center justify-center rounded-xl bg-success text-primary-foreground">
          <ShieldCheck size={18} />
        </span>
        <span className="text-sm font-semibold text-foreground">{t('home.preview.secure')}</span>
      </div>
    </div>
  )
}
