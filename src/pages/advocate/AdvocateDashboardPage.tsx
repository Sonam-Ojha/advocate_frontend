import { NotebookPen, ShieldCheck, Sparkles } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Badge, Button, Dialog, FloatingActionButton, PageHeader, type Tone } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { useCurrentPractice } from '@/features/chambers/practice'
import type { ChamberPermission } from '@/features/chambers/types'
import { DashboardError, DashboardLoading } from '@/features/dashboard/DashboardStates'
import { LockedWidget } from '@/features/dashboard/ExtraWidgets'
import { formatToday } from '@/features/dashboard/format'
import { fallbackWidgets } from '@/features/dashboard/layout'
import { useAdvocateDashboard } from '@/features/dashboard/queries'
import { renderAdvocateWidget, widgetIcons, widgetSpan } from '@/features/dashboard/registry'
import type { AdvocateDashboardData, QuickAction, QuickActionKey } from '@/features/dashboard/types'
import { DashboardOnboarding } from '@/features/onboarding/Onboarding'
import { CasePicker, type PickedCase } from '@/features/practice/CasePicker'
import { usePreferences } from '@/features/preferences/queries'
import { paths } from '@/routes/paths'

/** Quick actions that need a permission in the selected practice (Phase 08; Phase 15 additions). */
const actionPermission: Partial<Record<QuickActionKey, ChamberPermission>> = {
  new_case: 'cases.manage',
  add_client: 'cases.manage',
  add_case_note: 'cases.manage',
  schedule_hearing: 'hearings.manage',
  upload_document: 'documents.upload',
  record_income: 'finances.manage',
  record_expense: 'finances.manage',
  record_payment: 'finances.manage',
}

/** Where each quick action leads (D4); `add_case_note` first asks for the case. */
const quickRoutes: Partial<Record<QuickActionKey, string>> = {
  edit_profile: paths.advocate.settings,
  new_case: paths.advocate.newCase,
  new_message: paths.advocate.newChat,
  add_client: paths.advocate.newClient,
  schedule_hearing: paths.advocate.newHearing(),
  add_task: paths.advocate.newTask(),
  upload_document: paths.advocate.newDocument(),
  ask_legal_ai: paths.advocate.newAiConversation,
  record_income: paths.advocate.newEntry('income'),
  record_expense: paths.advocate.newEntry('expense'),
  record_payment: paths.advocate.newPayment(),
  create_reminder: paths.advocate.newReminder,
}

const verificationTone: Record<AdvocateDashboardData['verification_status'], Tone> = {
  unverified: 'neutral',
  pending: 'warning',
  verified: 'success',
}

/**
 * Advocate dashboard. Every widget shows real data from `GET /dashboard/advocate` (or an honest notice
 * for a module that is not built). The layout is fixed (owner rule 2026-12-16: no customizing): every widget of
 * `GET /account/preferences` in the server's order with its availability (the Phase 04–14 order when it cannot be
 * loaded), and the onboarding checklist and tour appear until finished (D6).
 *
 * Grid: one column on phones, two from 768px (tablet, beside the icon rail), three from 1280px.
 */
export function AdvocateDashboardPage() {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const query = useAdvocateDashboard()
  const preferences = usePreferences()
  const { can } = useCurrentPractice()
  const [notePicker, setNotePicker] = useState(false)
  const [noteCase, setNoteCase] = useState<PickedCase | null>(null)
  const data = query.data
  const prefs = preferences.data

  const subtitle = [formatToday(i18n.resolvedLanguage), data?.practice ? t('dashboard.practiceLabel', { name: data.practice.name }) : null].filter(Boolean).join(' · ')

  const allowed = (action: QuickAction) => {
    const permission = actionPermission[action.key]
    return !permission || can(permission)
  }
  const quickActions: QuickAction[] = data?.quick_actions ?? []
  const widgets = prefs?.dashboard.widgets ?? fallbackWidgets('advocate')


  const aiReady = data?.widgets.legal_ai.status === 'ready' && data.widgets.legal_ai.data.available && hasPermission('ai.assistant.use')

  return (
    <div className="flex flex-col gap-6" data-testid="advocate-dashboard">
      <PageHeader
        title={data ? t('dashboard.welcome', { name: data.user.name }) : t('dashboard.advocateTitle')}
        description={subtitle}
        actions={
          data ? (
            <>
              <Badge tone={verificationTone[data.verification_status]} icon={ShieldCheck} data-testid="verification-badge">
                {t(`account.verificationStatus.${data.verification_status}`)}
              </Badge>
            </>
          ) : null
        }
      />

      {prefs ? <DashboardOnboarding portal="advocate" onboarding={prefs.onboarding} /> : null}

      {query.isPending ? <DashboardLoading /> : null}
      {query.isError ? <DashboardError onRetry={() => void query.refetch()} retrying={query.isFetching} /> : null}

      {data ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:gap-6 xl:grid-cols-3" data-testid="dashboard-grid">
          {widgets
            .filter((widget) => widget.visible)
            .map((widget) => (
              <Fragment key={widget.key}>
                {widget.available ? (
                  renderAdvocateWidget(widget.key, data, {
                    quickActions: quickActions.filter(allowed),
                    quickRoutes,
                    quickHandlers: { add_case_note: () => setNotePicker(true) },
                  })
                ) : (
                  <LockedWidget title={t(`customize.widgets.${widget.key}`)} reason={widget.reason} icon={widgetIcons[widget.key]} className={widgetSpan[widget.key]} />
                )}
              </Fragment>
            ))}
        </div>
      ) : null}

      {aiReady ? <FloatingActionButton icon={Sparkles} label={t('dashboard.quickActions.ask_legal_ai')} to={paths.advocate.newAiConversation} extended tour="ai" /> : null}

      <Dialog
        open={notePicker}
        title={t('customize.notePicker.title')}
        description={t('customize.notePicker.description')}
        closeLabel={t('ui.close')}
        onClose={() => setNotePicker(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setNotePicker(false)}>
              {t('ui.cancel')}
            </Button>
            <Button
              icon={NotebookPen}
              disabled={!noteCase}
              onClick={() => {
                if (!noteCase) return
                setNotePicker(false)
                void navigate(`${paths.advocate.case(noteCase.uuid)}?tab=notes`)
              }}
            >
              {t('customize.notePicker.open')}
            </Button>
          </>
        }
      >
        <CasePicker value={noteCase} onChange={setNoteCase} label={t('customize.notePicker.case')} />
      </Dialog>
    </div>
  )
}
