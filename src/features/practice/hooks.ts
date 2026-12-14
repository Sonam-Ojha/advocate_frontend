import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'

/** Value that follows `value` after `delay` ms without changes (search boxes). */
export function useDebouncedValue<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/**
 * List filters kept in the URL (?q=…&status=…&page=…), so Back and shared
 * links restore the same view. Changing a filter resets the page.
 */
export function useListParams<K extends string>(keys: readonly K[], defaults: Partial<Record<K, string>> = {}) {
  const [params, setParams] = useSearchParams()
  const values = Object.fromEntries(keys.map((key) => [key, params.get(key) ?? defaults[key] ?? ''])) as Record<K, string>
  const page = Math.max(1, Number(params.get('page') ?? '1') || 1)

  const set = (key: K | 'page', value: string) => {
    setParams(
      (current) => {
        const next = new URLSearchParams(current)
        if (value === '' || value === (defaults as Record<string, string | undefined>)[key]) next.delete(key)
        else next.set(key, value)
        if (key !== 'page') next.delete('page')
        return next
      },
      { replace: true },
    )
  }

  return { values, page, set, setPage: (value: number) => set('page', value <= 1 ? '' : String(value)) }
}
