import {
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarDays,
  ClipboardCheck,
  FileText,
  Gauge,
  IndianRupee,
  Landmark,
  ListChecks,
  MessagesSquare,
  Scale,
  Sparkles,
  Users,
  Wallet,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { ChambersWidgetBody } from '@/features/chambers/ChambersWidget'
import { CourtTrackerWidget } from '@/features/courts/DashboardWidget'
import type { CourtTrackerWidgetData } from '@/features/courts/types'
import { FeesWidget } from '@/features/finance/DashboardWidgets'
import type { FeesWidgetData } from '@/features/finance/types'
import type { WidgetKey } from '@/features/preferences/types'
import { paths } from '@/routes/paths'
import { AccountSetupWidget } from './AccountSetupWidget'
import { ModuleWidgetCard } from './DashboardWidget'
import { ExpenseSummary, IncomeSummary, MessagesWidgetBody, TodayHearings } from './ExtraWidgets'
import { LegalAiWidgetBody } from './LegalAiWidget'
import { NotificationsWidget } from './NotificationsWidget'
import {
  AdvocateCases,
  AdvocateClients,
  AdvocateDocuments,
  AdvocateHearings,
  AdvocateTasks,
  ViewAll,
} from './PracticeWidgets'
import { QuickActions } from './QuickActions'
import type { AdvocateDashboardData, QuickAction, QuickActionKey, Widget } from './types'

/** Icon of each widget (also used in the customize list and for locked widgets). */
export const widgetIcons: Record<WidgetKey, LucideIcon> = {
  today_hearings: CalendarDays,
  upcoming_hearings: CalendarClock,
  active_cases: Briefcase,
  pending_tasks: ListChecks,
  recent_clients: Users,
  court_tracker: Landmark,
  income_summary: ArrowDownLeft,
  expense_summary: ArrowUpRight,
  pending_fees: IndianRupee,
  recent_documents: FileText,
  unread_messages: MessagesSquare,
  notifications: Bell,
  quick_actions: Zap,
  ai_shortcuts: Sparkles,
  chambers: Building2,
  account_setup: ClipboardCheck,
  next_hearing: CalendarClock,
  my_cases: Briefcase,
  case_status: Gauge,
  my_advocate: Scale,
  shared_documents: FileText,
  my_fees: Wallet,
}

/** Column span of each widget in the 1 / 2 / 3 column grid. */
export const widgetSpan: Partial<Record<WidgetKey, string>> = {
  quick_actions: 'md:col-span-2 xl:col-span-3',
  active_cases: 'md:col-span-2',
  notifications: 'md:col-span-2 xl:col-span-1',
  account_setup: 'md:col-span-2 xl:col-span-1',
  chambers: 'md:col-span-2 xl:col-span-1',
  pending_fees: 'md:col-span-2 xl:col-span-1',
  court_tracker: 'md:col-span-2',
  ai_shortcuts: 'md:col-span-2 xl:col-span-1',
  my_cases: 'md:col-span-2',
  next_hearing: 'md:col-span-2 xl:col-span-1',
}

export interface AdvocateRenderContext {
  quickActions: QuickAction[]
  quickRoutes: Partial<Record<QuickActionKey, string>>
  quickHandlers: Partial<Record<QuickActionKey, () => void>>
}

/** The advocate dashboard's renderer for one widget key; null when the payload has no data for it. */
export function renderAdvocateWidget(key: WidgetKey, data: AdvocateDashboardData, ctx: AdvocateRenderContext): ReactNode {
  const w = data.widgets
  const span = widgetSpan[key]
  switch (key) {
    case 'quick_actions':
      return (
        <div className={span}>
          <QuickActions actions={ctx.quickActions} routes={ctx.quickRoutes} handlers={ctx.quickHandlers} />
        </div>
      )
    case 'active_cases':
      return <ModuleWidgetCard widget={w.cases} copyKey="cases" icon={Briefcase} className={span} action={<ViewAll to={paths.advocate.cases} />} renderData={(cases) => <AdvocateCases data={cases} />} />
    case 'notifications':
      return <NotificationsWidget widget={w.notifications} className={span} />
    case 'upcoming_hearings':
      return <ModuleWidgetCard widget={w.hearings} copyKey="hearings" icon={CalendarClock} action={<ViewAll to={paths.advocate.hearings} />} renderData={(hearings) => <AdvocateHearings data={hearings} />} />
    case 'today_hearings':
      return (
        <ModuleWidgetCard widget={w.hearings} copyKey="today_hearings" icon={CalendarDays} action={<ViewAll to={paths.advocate.hearings} />} renderData={(hearings) => <TodayHearings data={hearings} />} />
      )
    case 'pending_tasks':
      return <ModuleWidgetCard widget={w.tasks} copyKey="tasks" icon={ListChecks} tone="warning" action={<ViewAll to={paths.advocate.tasks} />} renderData={(tasks) => <AdvocateTasks data={tasks} />} />
    case 'account_setup':
      return <AccountSetupWidget widget={w.account_setup} settingsTo={paths.advocate.settings} className={span} />
    case 'recent_clients':
      return <ModuleWidgetCard widget={w.clients} copyKey="clients" icon={Users} action={<ViewAll to={paths.advocate.clients} />} renderData={(clients) => <AdvocateClients data={clients} />} />
    case 'recent_documents':
      return (
        <ModuleWidgetCard widget={w.documents} copyKey="documents" icon={FileText} action={<ViewAll to={paths.advocate.documents} />} renderData={(documents) => <AdvocateDocuments data={documents} />} />
      )
    case 'chambers':
      return w.chambers ? (
        <ModuleWidgetCard
          widget={w.chambers}
          copyKey="chambers"
          icon={Building2}
          tone="accent"
          className={span}
          action={<ViewAll to={paths.advocate.chambers} />}
          renderData={(chambers) => <ChambersWidgetBody data={chambers} />}
        />
      ) : null
    case 'pending_fees':
      return (
        <ModuleWidgetCard<FeesWidgetData>
          widget={w.fees as Widget<FeesWidgetData>}
          copyKey="fees"
          icon={IndianRupee}
          tone="success"
          className={span}
          action={<ViewAll to={paths.advocate.finance} />}
          renderData={(fees) => <FeesWidget data={fees} />}
        />
      )
    case 'income_summary':
      return (
        <ModuleWidgetCard<FeesWidgetData>
          widget={w.fees as Widget<FeesWidgetData>}
          copyKey="income_summary"
          icon={ArrowDownLeft}
          tone="success"
          action={<ViewAll to={paths.advocate.entries('income')} />}
          renderData={(fees) => <IncomeSummary data={fees} />}
        />
      )
    case 'expense_summary':
      return (
        <ModuleWidgetCard<FeesWidgetData>
          widget={w.fees as Widget<FeesWidgetData>}
          copyKey="expense_summary"
          icon={ArrowUpRight}
          tone="warning"
          action={<ViewAll to={paths.advocate.entries('expense')} />}
          renderData={(fees) => <ExpenseSummary data={fees} />}
        />
      )
    case 'court_tracker':
      return (
        <ModuleWidgetCard<CourtTrackerWidgetData>
          widget={w.court_tracker as Widget<CourtTrackerWidgetData>}
          copyKey="court_tracker"
          icon={Landmark}
          className={span}
          action={<ViewAll to={paths.advocate.courts()} />}
          renderData={(court) => <CourtTrackerWidget data={court} />}
        />
      )
    case 'ai_shortcuts':
      return (
        <ModuleWidgetCard widget={w.legal_ai} copyKey="legal_ai" icon={Sparkles} tone="accent" className={span} action={<ViewAll to={paths.advocate.ai} />} renderData={(ai) => <LegalAiWidgetBody data={ai} />} />
      )
    case 'unread_messages':
      return w.messages ? (
        <ModuleWidgetCard widget={w.messages} copyKey="unread_messages" icon={MessagesSquare} action={<ViewAll to={paths.advocate.chat} />} renderData={(messages) => <MessagesWidgetBody data={messages} portal="advocate" />} />
      ) : null
    default:
      return null
  }
}
