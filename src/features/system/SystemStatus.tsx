import { CircleCheck, CircleMinus, CircleX, Database, HardDrive, Server, Zap, type LucideIcon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Card, CardBody, CardHeader, Spinner, type Tone } from '@/components/ui'
import { env } from '@/config/env'
import type { HealthStatus } from '@/lib/api/types'
import { useHealth } from './queries'

const CHECKS: Record<string, { labelKey: string; icon: LucideIcon }> = {
  database: { labelKey: 'system.database', icon: Database },
  cache: { labelKey: 'system.cache', icon: HardDrive },
  redis: { labelKey: 'system.redis', icon: Zap },
}

const STATUS: Record<HealthStatus, { key: string; tone: Tone; icon: LucideIcon }> = {
  ok: { key: 'system.ok', tone: 'success', icon: CircleCheck },
  not_configured: { key: 'system.notConfigured', tone: 'neutral', icon: CircleMinus },
  error: { key: 'system.error', tone: 'danger', icon: CircleX },
}

function statusOf(status: HealthStatus) {
  return STATUS[status] ?? STATUS.error
}

/** Live connectivity report from `GET /api/v1/health`. */
export function SystemStatus() {
  const { t } = useTranslation()
  const { data, isPending, isError } = useHealth()

  return (
    <Card>
      <section aria-labelledby="system-status">
        <CardHeader
          id="system-status"
          title={t('system.heading')}
          action={data ? <Badge tone="primary">{t('system.apiVersion', { version: data.version })}</Badge> : null}
        />
        <CardBody>
          {isPending ? (
            <p role="status" className="flex items-center gap-2 text-sm text-muted">
              <Spinner />
              {t('system.checking')}
            </p>
          ) : isError || !data ? (
            <Alert tone="danger" role="alert">
              {t('system.unreachable', { url: env.apiBaseUrl })}
            </Alert>
          ) : (
            <dl className="divide-y divide-border">
              <Row icon={Server} label={t('system.api')} status="ok" testId="status-api" />
              {Object.entries(data.checks).map(([name, check]) => (
                <Row
                  key={name}
                  icon={CHECKS[name]?.icon ?? Server}
                  label={CHECKS[name] ? t(CHECKS[name].labelKey) : name}
                  status={check.status}
                  testId={`status-${name}`}
                />
              ))}
            </dl>
          )}
        </CardBody>
      </section>
    </Card>
  )
}

function Row({ icon: Icon, label, status, testId }: { icon: LucideIcon; label: string; status: HealthStatus; testId: string }) {
  const { t } = useTranslation()
  const info = statusOf(status)
  return (
    <div className="flex items-center justify-between gap-4 py-3 first:pt-0 last:pb-0">
      <dt className="flex items-center gap-3 text-sm font-medium text-foreground">
        <Icon size={18} className="text-muted" aria-hidden />
        {label}
      </dt>
      <dd>
        <Badge tone={info.tone} icon={info.icon} data-testid={testId}>
          {t(info.key)}
        </Badge>
      </dd>
    </div>
  )
}
