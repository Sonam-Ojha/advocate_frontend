import { Briefcase, CalendarClock, ListChecks, NotebookPen, ShieldCheck, Sparkles, Users } from 'lucide-react'
import { Fragment, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { Badge, Button, Dialog, FloatingActionButton, PageHeader, type Tone } from '@/components/ui'
import { useAuth } from '@/features/auth/context'
import { useCurrentPractice } from '@/features/chambers/practice'
import type { ChamberPermission } from '@/features/chambers/types'
import { KpiCard, type Kpi } from '@/features/dashboard/charts'
import { runningTotal } from '@/features/dashboard/format'
import { DashboardError, DashboardLoading } from '@/features/dashboard/DashboardStates'
import { LockedWidget } from '@/features/dashboard/ExtraWidgets'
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
 * loaded), and the coach-mark tour appears until finished (D6).
 *
 * 2026-12-23: Super Admin style: four figure cards with trend lines on top (cases, hearings, tasks, clients — each only
 * when its widget is shown and usable), then the widget cards with their charts. Grid: one column on phones, two from
 * 768px, three from 1280px, filled densely so a wide card never leaves a hole.
 */
export function AdvocateDashboardPage() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { hasPermission } = useAuth()
  const query = useAdvocateDashboard()
  const preferences = usePreferences()
  const { can } = useCurrentPractice()
  const [notePicker, setNotePicker] = useState(false)
  const [noteCase, setNoteCase] = useState<PickedCase | null>(null)
  const data = query.data
  const prefs = preferences.data

  const allowed = (action: QuickAction) => {
    const permission = actionPermission[action.key]
    return !permission || can(permission)
  }
  const quickActions: QuickAction[] = data?.quick_actions ?? []
  const widgets = prefs?.dashboard.widgets ?? fallbackWidgets('advocate')


  const quickWidget = widgets.find((widget) => widget.key === 'quick_actions' && widget.visible)
  const usable = (key: string) => widgets.some((widget) => widget.key === key && widget.visible && widget.available)
  const kpis: Kpi[] = []
  if (data) {
    const w = data.widgets
    if (w.cases.status === 'ready' && usable('active_cases')) {
      const c = w.cases.data
      kpis.push({ key: 'cases', label: t('dashboard.kpi.cases'), value: c.total, caption: t('dashboard.kpi.casesCaption', { count: c.active }), icon: Briefcase, tone: 'primary', to: paths.advocate.cases, trend: c.trend && runningTotal(c.trend) })
    }
    if (w.hearings.status === 'ready' && (usable('upcoming_hearings') || usable('today_hearings'))) {
      const h = w.hearings.data
      kpis.push({ key: 'hearings', label: t('dashboard.kpi.hearings'), value: h.this_week, caption: t('dashboard.kpi.hearingsCaption', { count: h.today }), icon: CalendarClock, tone: 'accent', to: paths.advocate.hearings, trend: h.ahead?.map((day) => day.value) })
    }
    if (w.tasks.status === 'ready' && usable('pending_tasks')) {
      const k = w.tasks.data
      const undated = k.no_due_date ?? 0
      kpis.push({
        key: 'tasks',
        label: t('dashboard.kpi.tasks'),
        value: k.open,
        caption: t('dashboard.kpi.tasksCaption', { count: k.overdue }),
        icon: ListChecks,
        tone: 'warning',
        to: paths.advocate.tasks,
        shares: [
          { label: 'overdue', value: k.overdue, tone: 'danger' },
          { label: 'today', value: k.due_today, tone: 'warning' },
          { label: 'upcoming', value: Math.max(0, k.open - k.overdue - k.due_today - undated), tone: 'primary' },
          { label: 'undated', value: undated, tone: 'muted' },
        ],
      })
    }
    if (w.clients.status === 'ready' && usable('recent_clients')) {
      const c = w.clients.data
      kpis.push({ key: 'clients', label: t('dashboard.kpi.clients'), value: c.total, caption: t('dashboard.kpi.clientsCaption', { count: c.with_portal }), icon: Users, tone: 'success', to: paths.advocate.clients, trend: c.trend && runningTotal(c.trend) })
    }
  }

  const aiReady = data?.widgets.legal_ai.status === 'ready' && data.widgets.legal_ai.data.available && hasPermission('ai.assistant.use')

  return (
    <div className="flex flex-col gap-6" data-testid="advocate-dashboard">
      <PageHeader
        title={data ? t('dashboard.welcome', { name: data.user.name }) : t('dashboard.advocateTitle')}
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

      {kpis.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="dashboard-kpis">
          {kpis.map((kpi) => (
            <KpiCard key={kpi.key} kpi={kpi} />
          ))}
        </div>
      ) : null}

      {/* Quick actions sit right under the figures (as in the app), whatever their place in the server's order. */}
      {data && quickWidget ? (
        quickWidget.available ? (
          renderAdvocateWidget('quick_actions', data, {
            quickActions: quickActions.filter(allowed),
            quickRoutes,
            quickHandlers: { add_case_note: () => setNotePicker(true) },
          })
        ) : (
          <LockedWidget title={t('customize.widgets.quick_actions')} reason={quickWidget.reason} icon={widgetIcons.quick_actions} />
        )
      ) : null}

      {data ? (
        <div className="grid grid-flow-row-dense grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="dashboard-grid">
          {widgets
            .filter((widget) => widget.visible && widget.key !== 'quick_actions')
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
