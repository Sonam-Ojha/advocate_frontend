import { useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { InTabContext, PageHeader, TabPanel, Tabs } from '@/components/ui'

export type HubTab = { value: string; label: string; show?: boolean; render: () => ReactNode }

/**
 * Super Admin: a page made of other pages, one per tab, under the page title (`label`). The tab lives in `?tab=` (inner sections use `?view=`); tabs
 * with `show: false` (no permission) are left out, and an unknown tab opens the first one. The open tab's page actions
 * (Export CSV, New, …) sit at the right of the tab list.
 */
export function TabHub({ label, tabs, testId, param = 'tab' }: { label: string; tabs: HubTab[]; testId: string; param?: string }) {
  const [params, setParams] = useSearchParams()
  const [actions, setActions] = useState<HTMLElement | null>(null)
  const visible = tabs.filter((tab) => tab.show !== false)
  const current = visible.find((tab) => tab.value === params.get(param)) ?? visible[0]
  if (!current) return null

  return (
    <div className="flex flex-col gap-6" data-testid={testId}>
      <PageHeader title={label} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          label={label}
          value={current.value}
          items={visible.map(({ value, label: text }) => ({ value, label: text }))}
          onChange={(value) => setParams({ [param]: value }, { replace: true })}
        />
        <div ref={setActions} className="flex flex-wrap items-center gap-2 empty:hidden" />
      </div>
      <TabPanel label={label} value={current.value}>
        <InTabContext.Provider value={{ actions }}>{current.render()}</InTabContext.Provider>
      </TabPanel>
    </div>
  )
}
