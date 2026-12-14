import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BadgeCheck, Globe, KeyRound, LifeBuoy, LogOut, RotateCcw, Save, Smartphone } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Alert, Badge, Button, ButtonLink, Card, CardBody, CardHeader, EmptyState, Input, PageHeader, Select, SkeletonRows } from '@/components/ui'
import { SUPPORTED_LOCALES } from '@/config/locales'
import { accountApi, type Device } from '@/features/auth/api'
import { ChatPrivacyCard, FontSizeCard } from '@/features/account/DisplayCards'
import { AdminInvitationsCard } from '@/features/admin/AdminInvitationsCard'
import { AppealsSettingsCard } from '@/features/appeals/AppealsPage'
import { PeopleAccountCards } from '@/features/people/AccountCards'
import { InviteSettingsCard } from '@/features/referrals/InviteSettingsCard'
import { EmailVerificationCard } from '@/features/auth/EmailVerificationCard'
import { useAuth } from '@/features/auth/context'
import { fieldErrors, formError } from '@/features/auth/formErrors'
import { ReminderSettingsCard } from '@/features/hearings/ReminderSettingsCard'
import { DeliveryHistoryCard, NotificationPreferencesCard } from '@/features/notifications/SettingsCards'
import type { AuthUser } from '@/features/auth/types'
import { usePublicConfig } from '@/features/system/queries'
import { ReplayOnboardingButton } from '@/features/onboarding/ReplayOnboarding'
import { paths } from '@/routes/paths'

const devicesKey = ['account', 'devices'] as const

/**
 * Settings page of every portal: profile, email verification (Phase 09), language, password, devices, sign-out;
 * for advocates and clients also notification channels and delivery history,
 * and for advocates the practice's hearing reminder timings (Phase 07).
 */
export function AccountSettingsPage() {
  const { t } = useTranslation()
  const { user } = useAuth()
  if (!user) return null
  const advocate = user.roles.includes('advocate')
  const notifications = advocate || user.roles.includes('client')

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={t('account.title')} description={t('account.description')} />
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
        <div className="flex flex-col gap-6">
          <ProfileCard key={`profile-${user.uuid}-${user.locale}`} user={user} />
          {user.email ? <EmailVerificationCard key={`email-${user.uuid}-${user.email}`} user={user} /> : null}
          {advocate ? <AdvocateCard key={`advocate-${user.uuid}`} user={user} /> : null}
          {advocate ? <AdminInvitationsCard /> : null}
          {notifications ? <PeopleAccountCards advocate={advocate} deletion={!user.admin} /> : null}
        </div>
        <div className="flex flex-col gap-6">
          <FontSizeCard />
          {advocate ? <OnboardingCard portal="advocate" /> : null}
          {advocate ? <AppealsSettingsCard portal="advocate" /> : null}
          {advocate ? <InviteSettingsCard portal="advocate" /> : null}
          <PasswordCard user={user} />
          <DevicesCard user={user} />
          <SessionCard user={user} />
        </div>
      </div>
      {notifications ? (
        <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-2">
          <div className="flex flex-col gap-6" id="notifications">
            <NotificationPreferencesCard />
            {advocate ? <ReminderSettingsCard /> : null}
          </div>
          <div className="flex flex-col gap-6">
            <ChatPrivacyCard />
            <DeliveryHistoryCard />
          </div>
        </div>
      ) : null}
    </div>
  )
}

/** Phase 15 (D6/D13): replay the getting-started guide and open help and support. */
function OnboardingCard({ portal }: { portal: 'advocate' }) {
  const { t } = useTranslation()
  return (
    <Card role="region" aria-labelledby="onboarding-settings-heading">
      <CardHeader id="onboarding-settings-heading" title={t('onboarding.replayTitle')} description={t('onboarding.replayDescription')} />
      <CardBody className="flex flex-wrap gap-2">
        <ReplayOnboardingButton portal={portal} icon={RotateCcw} />
        <ButtonLink to={paths[portal].help} variant="ghost" icon={LifeBuoy}>
          {t('help.title')}
        </ButtonLink>
      </CardBody>
    </Card>
  )
}

function useFormFeedback(error: unknown) {
  const { t } = useTranslation()
  return {
    errors: fieldErrors(error),
    message: formError(error, t('auth.genericError'), t('auth.networkError')),
  }
}

function Feedback({ message, success }: { message: string | null; success: string | null }) {
  if (message) {
    return (
      <Alert tone="danger" role="alert">
        {message}
      </Alert>
    )
  }
  if (success) {
    return (
      <Alert tone="success" role="status">
        {success}
      </Alert>
    )
  }
  return null
}

function SettingsCard({ id, title, description, children }: { id: string; title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <Card role="region" aria-labelledby={id}>
      <CardHeader id={id} title={title} description={description} />
      <CardBody className="flex flex-col gap-4">{children}</CardBody>
    </Card>
  )
}

function ProfileCard({ user }: { user: AuthUser }) {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const [name, setName] = useState(user.name)
  const [email, setEmail] = useState(user.email ?? '')
  const [locale, setLocale] = useState(user.locale)
  // Follow a language chosen elsewhere (header switcher, Appearance) so saving the profile keeps it.
  const [seenLocale, setSeenLocale] = useState(user.locale)
  if (user.locale !== seenLocale) {
    setSeenLocale(user.locale)
    setLocale(user.locale)
  }
  const [saved, setSaved] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: accountApi.updateProfile,
    onSuccess: (updated) => {
      setUser(updated)
      setSaved(t('account.saved'))
    },
  })
  const { errors, message } = useFormFeedback(save.error)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setSaved(null)
    save.mutate({ name, email: email.trim() || null, locale })
  }

  return (
    <SettingsCard id="profile-heading" title={t('account.profileTitle')} description={t('account.profileDescription')}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Feedback message={message} success={saved} />
        <Input label={t('account.name')} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} error={errors.name} required />
        <Input
          label={t('account.email')}
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          hint={user.email ? (user.email_verified_at ? t('account.verified') : t('account.notVerified')) : undefined}
        />
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium text-foreground">{t('account.phone')}</span>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-foreground">{user.phone ?? t('account.notSet')}</span>
            {user.phone ? (
              <Badge tone={user.phone_verified_at ? 'success' : 'neutral'} icon={user.phone_verified_at ? BadgeCheck : undefined}>
                {user.phone_verified_at ? t('account.verified') : t('account.notVerified')}
              </Badge>
            ) : null}
          </div>
          <p className="text-xs text-muted">{t('account.phoneNote')}</p>
        </div>
        <Select label={t('account.language')} hint={t('account.languageHint')} value={locale} onChange={(e) => setLocale(e.target.value)} error={errors.locale}>
          {SUPPORTED_LOCALES.map((option) => (
            <option key={option.code} value={option.code} lang={option.code}>
              {option.nativeName}
            </option>
          ))}
        </Select>
        <Button type="submit" icon={Save} loading={save.isPending} className="self-start">
          {t('account.save')}
        </Button>
      </form>
    </SettingsCard>
  )
}

function AdvocateCard({ user }: { user: AuthUser }) {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const profile = user.advocate_profile
  const [enrollment, setEnrollment] = useState(profile?.enrollment_number ?? '')
  const [council, setCouncil] = useState(profile?.bar_council ?? '')
  const [saved, setSaved] = useState<string | null>(null)
  const status = profile?.verification_status ?? 'unverified'

  const save = useMutation({
    mutationFn: accountApi.updateAdvocateProfile,
    onSuccess: (updated) => {
      setUser(updated)
      setSaved(t('account.saved'))
    },
  })
  const { errors, message } = useFormFeedback(save.error)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setSaved(null)
    save.mutate({ enrollment_number: enrollment.trim() || null, bar_council: council.trim() || null })
  }

  return (
    <SettingsCard id="advocate-heading" title={t('account.advocateTitle')} description={t('account.advocateDescription')}>
      <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
        <Feedback message={message} success={saved} />
        <div className="flex items-center gap-2 text-sm">
          <span className="font-medium text-foreground">{t('account.verification')}:</span>
          <Badge tone={status === 'verified' ? 'success' : status === 'pending' ? 'warning' : 'neutral'} data-testid="verification-status">
            {t(`account.verificationStatus.${status}`)}
          </Badge>
        </div>
        <Input label={t('account.enrollmentNumber')} value={enrollment} onChange={(e) => setEnrollment(e.target.value)} error={errors.enrollment_number} />
        <Input label={t('account.barCouncil')} value={council} onChange={(e) => setCouncil(e.target.value)} error={errors.bar_council} />
        <Button type="submit" icon={Save} loading={save.isPending} className="self-start">
          {t('account.save')}
        </Button>
      </form>
    </SettingsCard>
  )
}

function PasswordCard({ user }: { user: AuthUser }) {
  const { t } = useTranslation()
  const { setUser } = useAuth()
  const queryClient = useQueryClient()
  const minPassword = usePublicConfig().data?.auth?.password_min_length ?? 8
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [saved, setSaved] = useState<string | null>(null)

  const save = useMutation({
    mutationFn: accountApi.updatePassword,
    onSuccess: (updated) => {
      setUser(updated)
      setCurrent('')
      setPassword('')
      setConfirmation('')
      setSaved(t('account.passwordSaved'))
      void queryClient.invalidateQueries({ queryKey: devicesKey })
    },
  })
  const { errors, message } = useFormFeedback(save.error)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    setSaved(null)
    save.mutate({ current_password: user.has_password ? current : undefined, password, password_confirmation: confirmation })
  }

  const description = user.has_password ? t('account.passwordDescription', { min: minPassword }) : t('account.setPasswordDescription')

  return (
    <SettingsCard id="password-heading" title={t('account.passwordTitle')} description={description}>
      {!user.email ? (
        <Alert tone="info">{t('account.passwordNeedsEmail')}</Alert>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-4" noValidate>
          <Feedback message={message} success={saved} />
          {/* Lets password managers attach the new password to the right account. */}
          <input type="email" autoComplete="username" value={user.email} readOnly hidden />
          {user.has_password ? (
            <Input
              label={t('account.currentPassword')}
              type="password"
              autoComplete="current-password"
              value={current}
              onChange={(e) => setCurrent(e.target.value)}
              error={errors.current_password}
              required
            />
          ) : null}
          <Input
            label={t('account.newPassword')}
            type="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={errors.password}
            required
          />
          <Input
            label={t('account.confirmPassword')}
            type="password"
            autoComplete="new-password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            required
          />
          <Button type="submit" icon={KeyRound} loading={save.isPending} className="self-start">
            {user.has_password ? t('account.updatePassword') : t('account.setPassword')}
          </Button>
        </form>
      )}
    </SettingsCard>
  )
}

/**
 * Phase 19 (D3): mobile app sign-ins and website sessions of this account (device label, masked network, last used). Ending
 * another website session signs that browser out on its next request; ending this one is signing out here.
 */
function DevicesCard({ user }: { user: AuthUser }) {
  const { t, i18n } = useTranslation()
  const queryClient = useQueryClient()
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const devices = useQuery({ queryKey: devicesKey, queryFn: accountApi.devices })
  const revoke = useMutation({
    mutationFn: (device: Device) => (device.kind === 'web' ? accountApi.endSession(device.id) : accountApi.revokeDevice(device.id)),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: devicesKey }),
  })
  const format = (iso: string) =>
    new Intl.DateTimeFormat(i18n.resolvedLanguage, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
  const signInPath = user.roles.includes('super_admin') ? paths.adminLogin : paths.login
  const end = (device: Device) => {
    if (device.kind === 'web' && device.current) {
      void signOut().finally(() => navigate(signInPath, { replace: true }))
      return
    }
    revoke.mutate(device)
  }
  const failure = revoke.error ? formError(revoke.error, t('auth.genericError'), t('auth.networkError')) : null

  return (
    <Card role="region" aria-labelledby="devices-heading" id="devices">
      <CardHeader id="devices-heading" title={t('account.devicesTitle')} description={t('account.devicesDescription')} />
      <CardBody className="flex flex-col gap-4">
        {failure ? (
          <Alert tone="danger" role="alert">
            {failure}
          </Alert>
        ) : null}
        {devices.isPending ? (
          <div>
            <SkeletonRows rows={2} avatar={false} label={t('system.checking')} />
          </div>
        ) : devices.isError ? (
          <Alert tone="danger">{t('account.devicesError')}</Alert>
        ) : devices.data.length === 0 ? (
          <EmptyState icon={Smartphone} title={t('account.noDevices')} as="h3" className="py-6" />
        ) : (
          <ul className="flex flex-col divide-y divide-border" aria-labelledby="devices-heading">
            {devices.data.map((device: Device) => {
              const web = device.kind === 'web'
              const Icon = web ? Globe : Smartphone
              return (
                <li key={`${device.kind ?? 'app'}-${device.id}`} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0" data-testid="account-device">
                  <Icon size={20} aria-hidden className="shrink-0 text-muted" />
                  <div className="min-w-0 basis-full sm:flex-1">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                      <span className="break-words">{device.name || t('accountSecurity.unknownDevice')}</span>
                      <Badge tone={web ? 'primary' : 'neutral'}>{t(web ? 'accountSecurity.kinds.web' : 'accountSecurity.kinds.app')}</Badge>
                      {device.current ? <Badge tone="success">{t('account.thisDevice')}</Badge> : null}
                    </p>
                    <p className="text-xs text-muted">
                      {[
                        device.network ? t('accountSecurity.network', { network: device.network }) : null,
                        device.last_used_at ? t('account.lastUsed', { date: format(device.last_used_at) }) : t('account.neverUsed'),
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => end(device)}
                    loading={revoke.isPending && revoke.variables?.id === device.id}
                    aria-label={
                      web
                        ? t(device.current ? 'accountSecurity.signOutHereLabel' : 'accountSecurity.endSessionLabel', { name: device.name })
                        : t('account.signOutDeviceLabel', { name: device.name })
                    }
                  >
                    {web && !device.current ? t('accountSecurity.endSession') : t('account.signOutDevice')}
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </CardBody>
    </Card>
  )
}

function SessionCard({ user }: { user: AuthUser }) {
  const { t } = useTranslation()
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [pending, setPending] = useState<'here' | 'everywhere' | null>(null)
  const signInPath = user.roles.includes('super_admin') ? paths.adminLogin : paths.login

  const run = async (everywhere: boolean) => {
    setPending(everywhere ? 'everywhere' : 'here')
    try {
      await signOut({ everywhere })
    } finally {
      navigate(signInPath, { replace: true })
    }
  }

  return (
    <SettingsCard id="session-heading" title={t('account.sessionTitle')} description={t('account.sessionDescription')}>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" icon={LogOut} loading={pending === 'here'} disabled={pending !== null} onClick={() => void run(false)}>
          {t('account.signOut')}
        </Button>
        <Button variant="danger" icon={LogOut} loading={pending === 'everywhere'} disabled={pending !== null} onClick={() => void run(true)}>
          {t('account.signOutEverywhere')}
        </Button>
      </div>
      <p className="text-xs text-muted">{t('account.signOutEverywhereNote')}</p>
    </SettingsCard>
  )
}
