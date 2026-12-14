import type { Hearing, Reminder } from '@/features/hearings/types'
import type { LegalCase } from '@/features/practice/types'
import type { Task } from '@/features/tasks/types'
import { makeUser } from './utils'

export const advocateUser = (overrides = {}) => makeUser(['advocate'], ['portal.advocate.access'], { name: 'Asha Verma', ...overrides })
export const clientUser = (overrides = {}) => makeUser(['client'], ['portal.client.access'], { name: 'Ravi Kumar', ...overrides })

export function makeHearing(overrides: Partial<Hearing> = {}): Hearing {
  return {
    uuid: 'hearing-1',
    case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' },
    hearing_date: '2026-12-09',
    hearing_time: '10:30',
    court_name: 'District Court, Lucknow',
    courtroom: 'Court 4',
    judge_name: 'Hon. R. Singh',
    purpose: 'Arguments',
    notes: 'Carry the trial court record.',
    status: 'scheduled',
    outcome: null,
    adjournment_reason: null,
    outcome_recorded_at: null,
    previous: null,
    next: null,
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  }
}

export function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    uuid: 'task-1',
    title: 'File vakalatnama',
    description: null,
    priority: 'high',
    status: 'open',
    due_date: '2026-12-10',
    due_time: null,
    overdue: false,
    case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' },
    assignee: { uuid: 'user-1', name: 'Asha Verma' },
    created_by: { uuid: 'user-1', name: 'Asha Verma' },
    completed_at: null,
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  }
}

export function makeReminder(overrides: Partial<Reminder> = {}): Reminder {
  return {
    uuid: 'rem-1',
    audience: 'advocate',
    recipient: 'Asha Verma',
    days_before: 4,
    hearing_date: '2026-12-20',
    remind_at: '2026-12-16T03:30:00+00:00',
    status: 'pending',
    skip_reason: null,
    sent_at: null,
    deliveries: [],
    ...overrides,
  }
}

export function makeCase(overrides: Partial<LegalCase> = {}): LegalCase {
  return {
    uuid: 'case-1',
    title: 'Sharma v. State of UP',
    case_number: 'Crl.A. 12/2026',
    cnr_number: null,
    filing_year: 2026,
    category: 'criminal',
    case_type: 'Crl.A.',
    court_name: 'District Court, Lucknow',
    court_location: 'Lucknow',
    judge_name: 'Hon. R. Singh',
    petitioner: 'Ravi Kumar',
    respondent: 'State of Uttar Pradesh',
    opposing_advocate: null,
    client_side: 'petitioner',
    status: 'active',
    priority: 'normal',
    filed_on: null,
    next_hearing_date: '2026-12-20',
    description: null,
    archived: false,
    archived_at: null,
    advocate: { uuid: 'adv-1', name: 'Asha Verma' },
    clients: [{ uuid: 'client-1', name: 'Ravi Kumar', phone: null, archived: false }],
    acts: [],
    created_at: '2026-12-01T10:00:00+00:00',
    updated_at: '2026-12-01T10:00:00+00:00',
    ...overrides,
  }
}

export const caseDetail = (overrides: Partial<LegalCase> = {}, counts = {}) => ({
  case: makeCase(overrides),
  counts: { notes: 0, timeline: 0, documents: 0, hearings: 2, tasks: 1, ...counts },
})
