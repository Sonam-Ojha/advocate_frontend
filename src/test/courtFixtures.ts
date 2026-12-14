import type { BoardRoom, CaseCourtRecord, CauseListItem, Court, CourtEntry, CourtroomUpdate, CourtStatus, CourtTracking } from '@/features/courts/types'

/** Court tracker fixtures (Phase 12). "Today" in these tests is Thursday 10 December 2026, 11:00 local time. */
export const court: Court = {
  uuid: 'court-1',
  name: 'Delhi High Court',
  type: 'high_court',
  city: 'New Delhi',
  state: 'Delhi',
  is_active: true,
  courtrooms: [{ uuid: 'room-1', name: 'Court No. 5', judge_name: 'Justice A. Rao', is_active: true }],
}

export const roomRef = {
  uuid: 'room-1',
  name: 'Court No. 5',
  judge_name: 'Justice A. Rao',
  is_active: true,
  court: { uuid: 'court-1', name: 'Delhi High Court', type: 'high_court' as const, city: 'New Delhi', state: 'Delhi', is_active: true },
}

export const makeUpdate = (overrides: Partial<CourtroomUpdate> = {}): CourtroomUpdate => ({
  uuid: 'update-1',
  status: 'in_progress',
  item_number: 12,
  case_reference: null,
  note: null,
  source: 'community',
  provider: null,
  provider_label: null,
  reported_by: { uuid: 'user-2', name: 'Meera Nair' },
  reported_at: new Date(2026, 11, 10, 10, 55, 0).toISOString(),
  stale: false,
  ...overrides,
})

export const makeBoardRoom = (overrides: Partial<BoardRoom> = {}): BoardRoom => ({
  ...roomRef,
  current: makeUpdate(),
  my_items: [
    { uuid: 'item-1', item_number: 15, case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' }, state: 'approaching', ahead: 3 },
  ],
  ...overrides,
})

export const makeCauseItem = (overrides: Partial<CauseListItem> = {}): CauseListItem => ({
  uuid: 'item-1',
  list_date: '2026-12-10',
  item_number: 15,
  notes: null,
  source: 'manual',
  provider: null,
  provider_label: null,
  case: { uuid: 'case-1', title: 'Sharma v. State of UP', case_number: 'Crl.A. 12/2026' },
  courtroom: roomRef,
  added_by: { uuid: 'user-1', name: 'Asha Verma' },
  updated_at: null,
  ...overrides,
})

export const makeCourtStatus = (overrides: Partial<CourtStatus> = {}): CourtStatus => ({
  today: '2026-12-10',
  timezone: 'Asia/Kolkata',
  provider: null,
  reporting: { mode: 'all', state: 'allowed' },
  approaching_items: 5,
  stale_minutes: 30,
  official: {
    cnr_search_url: 'https://services.ecourts.gov.in/ecourtindia_v6/',
    high_court_url: null,
    cause_list_url: null,
    sms_number: '9766899899',
    sms_prefix: 'ECOURTS',
  },
  ...overrides,
})

export const makeEntry = (overrides: Partial<CourtEntry> = {}): CourtEntry => ({
  uuid: 'entry-1',
  kind: 'hearing',
  entry_date: '2026-11-20',
  title: 'Arguments',
  details: 'Part heard.',
  next_date: '2026-12-18',
  judge: null,
  order_url: null,
  document: null,
  source: 'manual',
  provider: null,
  provider_label: null,
  editable: true,
  added_by: { uuid: 'user-1', name: 'Asha Verma' },
  updated_at: null,
  ...overrides,
})

export const makeTracking = (overrides: Partial<CourtTracking> = {}): CourtTracking => ({
  court_status: 'Pending',
  stage: 'Arguments',
  filing_number: null,
  registration_number: null,
  court_and_judge: null,
  first_hearing_date: null,
  next_hearing_date: '2026-12-18',
  decision_date: null,
  disposal_nature: null,
  source: 'manual',
  provider: null,
  provider_label: null,
  synced_at: null,
  last_sync_error: null,
  updated_by: { uuid: 'user-1', name: 'Asha Verma' },
  updated_at: '2026-12-09T08:00:00+00:00',
  ...overrides,
})

export const makeCourtRecord = (overrides: Partial<CaseCourtRecord> = {}): CaseCourtRecord => ({
  case: {
    uuid: 'case-1',
    title: 'Sharma v. State of UP',
    case_number: 'Crl.A. 12/2026',
    cnr_number: 'DLHC010012342024',
    court_name: 'Delhi High Court',
    archived: false,
    next_hearing_date: null,
  },
  tracking: null,
  next_date_in_diary: null,
  hearings: [],
  orders: [],
  cause_list: [],
  provider: null,
  can_refresh: false,
  can_manage: true,
  ...overrides,
})
