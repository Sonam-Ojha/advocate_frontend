import { createContext } from 'react'

/**
 * Set inside a tab of a tabbed page: the tab already names the page, so PageHeader shows no title and puts its
 * actions in `actions`, the spot at the right of the tab list.
 */
export const InTabContext = createContext<{ actions: HTMLElement | null } | null>(null)
