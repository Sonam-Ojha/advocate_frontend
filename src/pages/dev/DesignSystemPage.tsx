import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  FileText,
  Plus,
  Search,
  Settings,
  TrendingUp,
  Users,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'
import {
  Alert,
  Avatar,
  Badge,
  Button,
  ButtonLink,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  IconButton,
  IconTile,
  Input,
  PageHeader,
  Select,
  StatCard,
} from '@/components/ui'
import tokens from '@/design/tokens.json'
import { addLocaleExtras } from '@/lib/i18n'
import enDesignSystem from '@/locales/en/designSystem.json'
import hiDesignSystem from '@/locales/hi/designSystem.json'
import { PortalShell } from '@/layouts/PortalShell'
import { DesignSystemPhase15 } from './DesignSystemPhase15'
import { portals } from '@/routes/navigation'

// Dev-only strings live in their own bundle so they never ship in production.
addLocaleExtras('en', { designSystem: enDesignSystem })
addLocaleExtras('hi', { designSystem: hiDesignSystem })

/**
 * Development-only style guide (route registered only when
 * `import.meta.env.DEV`). Sample values here illustrate components; they are
 * not product data and never ship in a production build.
 */
export function DesignSystemPage() {
  const { t } = useTranslation()

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title={t('designSystem.title')}
        description={t('designSystem.subtitle')}
        actions={
          <ButtonLink to="/design-system/shell" iconRight={ArrowRight}>
            {t('designSystem.shellPreview')}
          </ButtonLink>
        }
      />

      <Card>
        <CardHeader title={t('designSystem.colours')} />
        <CardBody>
          <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {Object.entries(tokens.palette).map(([name, value]) => (
              <li key={name} className="flex flex-col gap-2">
                <span className="h-14 rounded-control border border-border" style={{ backgroundColor: value }} />
                <span className="text-xs font-medium text-foreground">{name}</span>
                <code className="text-xs text-muted">{value}</code>
              </li>
            ))}
          </ul>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('designSystem.typography')} />
        <CardBody className="flex flex-col gap-3">
          <p className="text-[28px] leading-9 font-bold tracking-tight">Inter 28 / Bold</p>
          <p className="text-lg font-semibold">Inter 18 / Semibold</p>
          <p className="text-base">{t('designSystem.sampleBody')}</p>
          <p lang="hi" className="font-[family-name:var(--font-hindi)] text-lg font-semibold">
            नोटो सैंस देवनागरी — अधिवक्ता प्रबंधन और विधिक कार्यक्षेत्र
          </p>
          <p className="text-sm text-muted">Text secondary 14 / Regular</p>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('designSystem.buttons')} />
        <CardBody className="flex flex-wrap items-center gap-3">
          <Button icon={Plus}>Primary</Button>
          <Button variant="secondary">Secondary</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="danger">Danger</Button>
          <Button loading>Loading</Button>
          <Button disabled>Disabled</Button>
          <Button size="sm">Small</Button>
          <IconButton icon={Search} label="Search" variant="secondary" />
          <IconButton icon={Settings} label="Settings" />
        </CardBody>
      </Card>

      <Card>
        <CardHeader title={t('designSystem.badges')} />
        <CardBody className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-2">
            <Badge>Neutral</Badge>
            <Badge tone="primary">Primary</Badge>
            <Badge tone="success" icon={TrendingUp}>
              Success
            </Badge>
            <Badge tone="warning">Warning</Badge>
            <Badge tone="danger">Danger</Badge>
            <Badge tone="accent">Accent</Badge>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <IconTile icon={Briefcase} tone="primary" />
            <IconTile icon={Users} tone="success" />
            <IconTile icon={FileText} tone="accent" />
            <IconTile icon={CalendarClock} tone="warning" />
            <Avatar name="Asha Verma" />
            <Avatar />
          </div>
        </CardBody>
      </Card>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label={t('designSystem.cards')}>
        <StatCard label={t('designSystem.sampleLabel')} value="128" icon={Briefcase} />
        <StatCard
          label={t('designSystem.sampleLabel')}
          value="24"
          icon={CalendarClock}
          tone="warning"
          footer={<Badge tone="success" icon={TrendingUp}>+4</Badge>}
        />
        <StatCard label={t('designSystem.sampleLabel')} value="56" icon={Users} tone="success" />
        <StatCard label={t('designSystem.sampleLabel')} value="9" icon={FileText} tone="accent" />
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('designSystem.forms')} />
          <CardBody className="flex flex-col gap-4">
            <Input label={t('designSystem.sampleLabel')} hint={t('designSystem.sampleHint')} placeholder="…" />
            <Input label={t('designSystem.sampleLabel')} error={t('designSystem.sampleError')} defaultValue="…" />
            <Select label={t('designSystem.sampleLabel')} defaultValue="a">
              <option value="a">Option A</option>
              <option value="b">Option B</option>
            </Select>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title={t('designSystem.feedback')} />
          <CardBody className="flex flex-col gap-3">
            <Alert tone="info">{t('designSystem.sampleHint')}</Alert>
            <Alert tone="success">{t('designSystem.sampleHint')}</Alert>
            <Alert tone="warning">{t('designSystem.sampleHint')}</Alert>
            <Alert tone="danger" title={t('designSystem.sampleLabel')}>
              {t('designSystem.sampleError')}
            </Alert>
          </CardBody>
        </Card>
      </div>

      <Card>
        <EmptyState icon={FileText} title={t('dashboard.reservedTitle')} description={t('dashboard.placeholder')} />
      </Card>

      <DesignSystemPhase15 />
    </div>
  )
}

/** Full-page preview of the portal frame without a signed-in user (development only). */
export function PortalShellPreviewPage() {
  const { t } = useTranslation()
  return (
    <PortalShell portal={portals.advocate} items={portals.advocate.nav} user={null}>
      <div className="flex flex-col gap-6">
        <PageHeader title={t('designSystem.shellTitle')} description={t('designSystem.shellBody')} />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard label={t('designSystem.sampleLabel')} value="128" icon={Briefcase} />
          <StatCard label={t('designSystem.sampleLabel')} value="24" icon={CalendarClock} tone="warning" />
          <StatCard label={t('designSystem.sampleLabel')} value="56" icon={Users} tone="success" />
          <StatCard label={t('designSystem.sampleLabel')} value="9" icon={FileText} tone="accent" />
        </div>
        <Card>
          <EmptyState icon={FileText} title={t('dashboard.reservedTitle')} description={t('dashboard.placeholder')} />
        </Card>
      </div>
    </PortalShell>
  )
}
