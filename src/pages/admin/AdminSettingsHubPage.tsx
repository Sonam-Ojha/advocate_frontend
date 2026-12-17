import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'
import { TabPanel, Tabs } from '@/components/ui'
import { useAdminAccess } from '@/features/admin/access'
import { AccountSettingsPage } from '@/pages/account/AccountSettingsPage'
import { AdminAuditPage } from '@/pages/admin/AdminAuditPage'
import { AdminRolesPage } from '@/pages/admin/AdminRolesPage'
import { AdminsPage } from '@/pages/admin/AdminsPage'
import { AppVersionsPage } from '@/pages/admin/AppControlPage'
import { IntegrationsPage } from '@/pages/admin/IntegrationsPage'

const TABS = ['admins', 'roles', 'integrations', 'versions', 'audit', 'account'] as const
type SettingsTab = (typeof TABS)[number]

const LABEL_KEYS: Record<SettingsTab, string> = {
  admins: 'adminNav.admins',
  roles: 'adminNav.roles',
  integrations: 'adminControlNav.integrations',
  versions: 'adminControl.app.versions.title',
  audit: 'adminNav.audit',
  account: 'nav.settings',
}

/**
 * Super Admin: one Settings page with tabs (the tab lives in `?tab=`): admins, roles and permissions,
 * integrations, app versions, audit log and the account settings. A tab is listed only when the admin may open it
 * (the server still decides); each tab is the page that used to have its own sidebar entry.
 */
export function AdminSettingsHubPage() {
  const { t } = useTranslation()
  const { can } = useAdminAccess()
  const [params, setParams] = useSearchParams()

  const allowed: Record<SettingsTab, boolean> = {
    admins: can('admins.view'),
    roles: can('roles.view'),
    integrations: can('integrations.view'),
    versions: can('app_control.view'),
    audit: can('audit.view'),
    account: true,
  }
  const visible = TABS.filter((tab) => allowed[tab])
  const wanted = params.get('tab') as SettingsTab | null
  const tab: SettingsTab = wanted && visible.includes(wanted) ? wanted : visible[0]
  const label = t('nav.settings')

  return (
    <div className="flex flex-col gap-6" data-testid="admin-settings-hub">
      <Tabs
        label={label}
        value={tab}
        items={visible.map((value) => ({ value, label: t(LABEL_KEYS[value]) }))}
        onChange={(value) => setParams({ tab: value }, { replace: true })}
      />
      <TabPanel label={label} value={tab}>
        {tab === 'admins' ? (
          <AdminsPage />
        ) : tab === 'roles' ? (
          <AdminRolesPage />
        ) : tab === 'integrations' ? (
          <IntegrationsPage />
        ) : tab === 'versions' ? (
          <AppVersionsPage />
        ) : tab === 'audit' ? (
          <AdminAuditPage />
        ) : (
          <AccountSettingsPage />
        )}
      </TabPanel>
    </div>
  )
}
