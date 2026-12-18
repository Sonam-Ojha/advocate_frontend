/** Phase 18 console types (web only): app control, campaigns, integrations. Mirrors the Laravel payloads. */

export type SettingType = 'bool' | 'text' | 'datetime' | 'version' | 'url' | 'email' | 'phone'

export interface AppSettingField {
  value: unknown
  default: unknown
  customized: boolean
  type: SettingType
  updated_at: string | null
  updated_by: { uuid: string; name: string } | null
}

export type AppSettingGroup = 'maintenance' | 'versions' | 'registration' | 'support'

export interface AppSettingsPayload {
  groups: Record<AppSettingGroup, Record<string, AppSettingField>>
  public: PublicAppSettings
}

export interface PublicAppSettings {
  maintenance: { enabled: boolean; message: { en: string; hi: string }; ends_at: string | null }
  versions: Record<'android' | 'ios', { minimum: string | null; latest: string | null; store_url: string | null }> & { message: { en: string | null; hi: string | null } }
  registration: { advocates: boolean; clients: boolean }
  support: { email: string | null; phone: string | null; whatsapp: string | null; hours: { en: string | null; hi: string | null } }
}

export interface FeatureMatrix {
  entitlements: string[]
  switches: string[]
  plans: { uuid: string; code: string; name: string; status: string | null; entitlements: string[]; switch_overrides: Record<string, boolean> }[]
  global: Record<string, boolean>
}

// ── Campaigns ──

export type CampaignStatus = 'draft' | 'scheduled' | 'sending' | 'sent' | 'cancelled'
export type CampaignAudience = 'all' | 'advocates' | 'clients' | 'selected'
export type CampaignChannel = 'in_app' | 'push' | 'email'

export interface CampaignPerson {
  uuid: string
  name: string
  roles: string[]
  email: string | null
  phone: string | null
}

export interface CampaignReport {
  total: number
  channels: Record<string, Record<string, number>>
  failures: Record<string, number>
}

export interface Campaign {
  uuid: string
  title_en: string
  title_hi: string | null
  audience: CampaignAudience
  filters: { verified_only?: boolean }
  channels: CampaignChannel[]
  emergency: boolean
  status: CampaignStatus
  scheduled_at: string | null
  started_at: string | null
  finished_at: string | null
  recipients_count: number
  created_at: string | null
  created_by: { uuid: string; name: string } | null
  sent_by: { uuid: string; name: string } | null
}

export interface CampaignDetail extends Campaign {
  body_en: string
  body_hi: string | null
  cancel_reason: string | null
  template: { uuid: string; name: string } | null
  selected: CampaignPerson[]
  audience_counts: AudienceCounts | null
  report: CampaignReport | null
  available_channels: Record<CampaignChannel, boolean>
}

export interface AudienceCounts {
  advocates: number
  clients: number
  total: number
}

export interface NotificationTemplate {
  uuid: string
  name: string
  title_en: string
  title_hi: string | null
  body_en: string
  body_hi: string | null
  archived: boolean
  updated_at: string | null
}

// ── Integrations ──

export type IntegrationCategory = 'payment' | 'push' | 'email' | 'sms' | 'whatsapp'
export type ValueSource = 'console' | 'env' | 'none'

export interface IntegrationProvider {
  key: string
  implemented: boolean
  selected: boolean
  credentials: { key: string; set: boolean; hint: string | null; source: ValueSource }[]
  settings: { key: string; value: string | number | null; source: ValueSource }[]
  required: string[]
}

export interface Integration {
  category: IntegrationCategory
  has_switch: boolean
  enabled: boolean | null
  enabled_source: 'console' | 'env'
  provider: string
  provider_source: 'console' | 'env'
  common: { key: string; value: string | null; source: 'console' | 'env' }[]
  providers: IntegrationProvider[]
  channel_active: boolean | null
  development_only?: boolean
  last_checked_at: string | null
  last_check_result: string | null
  updated_at: string | null
}
