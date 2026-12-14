import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ShieldCheck, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader } from '@/components/ui'
import { authKeys, useAuth } from '@/features/auth/context'
import { formError } from '@/features/auth/formErrors'
import { formatDateTime } from '@/features/dashboard/format'
import { apiEnvelope, apiRequest } from '@/lib/api/client'
import { paths } from '@/routes/paths'

interface MyAdminInvitation {
  uuid: string
  role: string
  permissions: string[]
  invited_by: string | null
  message: string | null
  expires_at: string
}

const key = ['account', 'admin-invitations'] as const

/**
 * Phase 16: an advocate's admin access — open invitations to the Super Admin console (accept / decline in their own
 * session) and, once granted, a link to the console. Shown only when there is something to show. The console itself is
 * web only and opens after the advocate confirms their password on the admin sign-in.
 */
export function AdminInvitationsCard() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: key, queryFn: () => apiRequest<{ items: MyAdminInvitation[] }>('/account/admin-invitations') })
  const answer = useMutation({
    mutationFn: async ({ uuid, accept }: { uuid: string; accept: boolean }) =>
      (await apiEnvelope<unknown>(`/account/admin-invitations/${uuid}/${accept ? 'accept' : 'reject'}`, { method: 'POST' })).message,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: key })
      void queryClient.invalidateQueries({ queryKey: authKeys.me })
    },
  })
  const items = query.data?.items ?? []
  if (!user || (items.length === 0 && !user.admin)) return null
  const failure = formError(answer.error, t('auth.genericError'), t('auth.networkError'))

  return (
    <Card role="region" aria-labelledby="admin-access-heading" data-testid="admin-access-card">
      <CardHeader id="admin-access-heading" title={t('adminConsole.access.title')} description={t('adminConsole.access.description')} />
      <CardBody className="flex flex-col gap-4">
        {answer.isSuccess && answer.data ? (
          <Alert tone="success" role="status">
            {answer.data}
          </Alert>
        ) : null}
        {failure ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        {user.admin ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 basis-full sm:flex-1">
              <p className="flex flex-wrap items-center gap-2 font-medium text-foreground">
                {t('adminConsole.access.granted')}
                <Badge tone="primary">{user.admin.level === 'owner' ? t('adminConsole.presetRoles.owner') : (user.admin.role_name ?? '')}</Badge>
              </p>
              <p className="text-sm text-muted">{t('adminConsole.access.webOnly')}</p>
            </div>
            <ButtonLink to={paths.admin.root} variant="secondary" icon={ShieldCheck}>
              {t('adminConsole.open')}
            </ButtonLink>
          </div>
        ) : null}
        {items.map((invitation) => (
          <div key={invitation.uuid} className="flex flex-col gap-3 rounded-card border border-border p-4" data-testid="admin-invitation">
            <div>
              <p className="font-medium text-foreground">{t('adminConsole.access.invited', { role: invitation.role, name: invitation.invited_by ?? '' })}</p>
              <p className="text-xs text-muted">
                {t('adminConsole.access.permissionsCount', { count: invitation.permissions.length })} ·{' '}
                {t('adminConsole.admins.expires', { date: formatDateTime(invitation.expires_at, i18n.resolvedLanguage) })}
              </p>
            </div>
            {invitation.message ? <p className="text-sm whitespace-pre-line text-muted-strong">{invitation.message}</p> : null}
            {!user.has_password ? <p className="text-sm text-warning-strong">{t('adminConsole.access.needsPassword')}</p> : null}
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="secondary" icon={X} loading={answer.isPending && answer.variables?.uuid === invitation.uuid && !answer.variables.accept} onClick={() => answer.mutate({ uuid: invitation.uuid, accept: false })}>
                {t('adminConsole.access.decline')}
              </Button>
              <Button icon={Check} disabled={!user.has_password} loading={answer.isPending && answer.variables?.uuid === invitation.uuid && answer.variables.accept} onClick={() => answer.mutate({ uuid: invitation.uuid, accept: true })}>
                {t('adminConsole.access.accept')}
              </Button>
            </div>
          </div>
        ))}
      </CardBody>
    </Card>
  )
}
