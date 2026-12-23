import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdminAiProvider, AdminAiSettings, AdminAiUsage, AdminAiUserUsage } from '@/features/ai/adminTypes'
import { bodyOf, calls, mockApi, ok, paged, type ApiHandler } from '@/test/api'
import { makeUser, renderRoute } from '@/test/utils'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 10, 0, 0))
})
afterEach(() => {
  vi.useRealTimers()
})

const admin = () => makeUser(['super_admin'], ['portal.admin.access', 'admin.ai.manage'], { name: 'Platform Admin' })
const SECRET = 'sk-test-0123456789abcdef'

function provider(overrides: Partial<AdminAiProvider> = {}): AdminAiProvider {
  return {
    key: 'claude',
    label: 'Claude (Anthropic)',
    enabled: true,
    configured: true,
    usable: true,
    external: true,
    model: null,
    effective_model: 'claude-opus-5-5',
    default_model: 'claude-opus-5-5',
    base_url: null,
    effective_base_url: 'https://api.anthropic.com',
    default_base_url: 'https://api.anthropic.com',
    needs_api_key: true,
    has_api_key: true,
    api_key_source: 'database',
    timeout_seconds: null,
    effective_timeout_seconds: 60,
    input_price_per_million: '3.000000',
    output_price_per_million: '15.000000',
    cost_tracking: 'estimate',
    last_tested_at: '2026-12-08T10:00:00+00:00',
    last_test_status: 'ok',
    last_test_error: null,
    updated_at: '2026-12-08T10:00:00+00:00',
    ...overrides,
  }
}

const providers = () => [
  provider(),
  provider({
    key: 'openai',
    label: 'OpenAI',
    enabled: false,
    configured: false,
    usable: false,
    effective_model: 'gpt-5-mini',
    default_model: 'gpt-5-mini',
    effective_base_url: 'https://api.openai.com/v1',
    default_base_url: 'https://api.openai.com/v1',
    has_api_key: false,
    api_key_source: 'none',
    input_price_per_million: null,
    output_price_per_million: null,
    cost_tracking: 'none',
    last_tested_at: null,
    last_test_status: null,
  }),
  provider({
    key: 'ollama',
    label: 'Ollama (local)',
    external: false,
    effective_model: 'llama3.2',
    default_model: 'llama3.2',
    effective_base_url: 'http://127.0.0.1:11434',
    default_base_url: 'http://127.0.0.1:11434',
    needs_api_key: false,
    has_api_key: false,
    api_key_source: 'none',
    input_price_per_million: null,
    output_price_per_million: null,
    cost_tracking: 'local',
    last_test_status: 'failed',
    last_test_error: 'connection_failed',
  }),
]

function settings(overrides: Partial<AdminAiSettings> = {}): AdminAiSettings {
  return {
    saved: true,
    default_provider: 'claude',
    fallback_providers: ['ollama'],
    fallback_enabled: true,
    daily_request_limit: 50,
    monthly_request_limit: 1000,
    daily_token_limit: null,
    monthly_token_limit: 3000000,
    max_output_tokens: 1024,
    chain: ['claude', 'ollama'],
    timezone: 'Asia/Kolkata',
    feature_enabled: true,
    updated_at: '2026-12-08T10:00:00+00:00',
    ...overrides,
  }
}

function api(extra: ApiHandler = () => undefined) {
  return mockApi((request) => {
    const handled = extra(request)
    if (handled) return handled
    const { method, path } = request
    if (method === 'GET' && path === '/admin/ai/providers') return ok({ providers: providers() })
    if (method === 'GET' && path === '/admin/ai/settings') return ok(settings())
  })
}

describe('Super Admin: AI providers', () => {
  it('shows one AI entry in the navigation and the AI pages as its tabs', async () => {
    api()
    renderRoute('/admin/ai', admin())
    const nav = await screen.findByRole('navigation', { name: 'Main navigation' })
    expect(within(nav).getByRole('link', { name: 'AI' })).toHaveAttribute('href', '/admin/ai')
    expect(within(nav).queryByRole('link', { name: 'AI providers' })).toBeNull()
    expect(await screen.findByRole('heading', { level: 1, name: 'Artificial Intelligence' })).toBeInTheDocument()
    for (const name of ['AI providers', 'AI settings', 'AI usage']) expect(screen.getByRole('tab', { name })).toBeInTheDocument()
  })

  it('shows status and key source, never a key, and saves a replacement key write-only', async () => {
    const fetchMock = api(({ method, path, body }) => {
      if (method === 'PATCH' && path === '/admin/ai/providers/claude') {
        return ok(provider({ model: (body as { model: string | null }).model, effective_model: 'claude-sonnet-5', last_test_status: null, last_tested_at: null }))
      }
    })
    renderRoute('/admin/ai/providers', admin())

    const claude = await screen.findByTestId('provider-claude')
    expect(within(claude).getByTestId('api-key-status')).toHaveTextContent('A key is saved (stored encrypted).')
    expect(within(claude).getByText('Configured')).toBeInTheDocument()
    expect(within(claude).getByText('External')).toBeInTheDocument()
    expect(within(screen.getByTestId('provider-openai')).getByTestId('api-key-status')).toHaveTextContent('No API key is set.')
    const ollama = screen.getByTestId('provider-ollama')
    expect(within(ollama).queryByTestId('api-key-status')).toBeNull()
    expect(within(ollama).getByTestId('last-test')).toHaveTextContent('Last test failed: The AI provider could not be reached.')

    const keyInput = within(claude).getByLabelText('Replace API key')
    expect(keyInput).toHaveAttribute('type', 'password')
    expect(keyInput).toHaveValue('')
    expect(within(claude).getByLabelText('Model')).toHaveAttribute('placeholder', 'claude-opus-5-5')
    expect(within(claude).getByLabelText('Input price per 1M tokens (USD)')).toHaveValue(3)

    await userEvent.type(within(claude).getByLabelText('Model'), 'claude-sonnet-5')
    await userEvent.type(keyInput, SECRET)
    await userEvent.click(within(claude).getByRole('button', { name: 'Save provider' }))

    expect(await within(claude).findByText('Provider settings saved.')).toBeInTheDocument()
    const body = bodyOf(calls(fetchMock, 'PATCH', '/admin/ai/providers/claude')[0])
    expect(body).toMatchObject({ model: 'claude-sonnet-5', api_key: SECRET, input_price_per_million: 3, output_price_per_million: 15, timeout_seconds: null })
    expect(body).not.toHaveProperty('enabled')
    // The key is gone from the page once saved.
    expect(within(claude).getByLabelText('Replace API key')).toHaveValue('')
    expect(document.body.innerHTML).not.toContain(SECRET)
  })

  it('does not send an empty key and can remove the saved key', async () => {
    const fetchMock = api(({ method, path }) =>
      method === 'PATCH' && path === '/admin/ai/providers/claude' ? ok(provider({ has_api_key: false, api_key_source: 'none' })) : undefined,
    )
    renderRoute('/admin/ai/providers', admin())
    const claude = await screen.findByTestId('provider-claude')

    await userEvent.click(within(claude).getByRole('button', { name: 'Remove saved key' }))
    await userEvent.click(within(within(claude).getByRole('group')).getByRole('button', { name: 'Remove saved key' }))
    await waitFor(() => expect(within(claude).getByTestId('api-key-status')).toHaveTextContent('No API key is set.'))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/admin/ai/providers/claude')[0])).toEqual({ clear_api_key: true })
  })

  it('turns a provider off with the switch', async () => {
    const fetchMock = api(({ method, path }) =>
      method === 'PATCH' && path === '/admin/ai/providers/claude' ? ok(provider({ enabled: false, usable: false })) : undefined,
    )
    renderRoute('/admin/ai/providers', admin())
    const toggle = await screen.findByRole('switch', { name: 'Use Claude (Anthropic)' })
    expect(toggle).toHaveAttribute('aria-checked', 'true')
    await userEvent.click(toggle)
    await waitFor(() => expect(toggle).toHaveAttribute('aria-checked', 'false'))
    expect(bodyOf(calls(fetchMock, 'PATCH', '/admin/ai/providers/claude')[0])).toEqual({ enabled: false })
  })

  it('tests a connection and shows the translated result with latency', async () => {
    api(({ method, path }) =>
      method === 'POST' && path === '/admin/ai/providers/claude/test'
        ? ok({
            ok: false,
            error_code: 'authentication_failed',
            model: 'claude-opus-5-5',
            latency_ms: 120,
            provider: provider({ last_test_status: 'failed', last_test_error: 'authentication_failed' }),
          })
        : undefined,
    )
    renderRoute('/admin/ai/providers', admin())
    const claude = await screen.findByTestId('provider-claude')
    expect(within(claude).getByText('Connection tests use free endpoints and spend no tokens.')).toBeInTheDocument()

    await userEvent.click(within(claude).getByRole('button', { name: 'Test connection' }))
    expect(await within(claude).findByTestId('test-result')).toHaveTextContent('Connection failed: The AI provider rejected the API key. · 120 ms')
    expect(within(claude).getByTestId('last-test')).toHaveTextContent('Last test failed: The AI provider rejected the API key.')
  })
})

describe('Super Admin: AI settings', () => {
  it('shows the chain and saves the default provider, fallback order and limits', async () => {
    const fetchMock = api(({ method, path, body }) =>
      method === 'PUT' && path === '/admin/ai/settings' ? ok(settings({ ...(body as Partial<AdminAiSettings>), chain: ['ollama', 'claude'] })) : undefined,
    )
    renderRoute('/admin/ai/settings', admin())

    const chain = await screen.findByTestId('ai-chain')
    expect(within(chain).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Claude (Anthropic)', 'Ollama (local)'])

    await userEvent.selectOptions(screen.getByLabelText('Default provider'), 'ollama')
    const fallback = screen.getByTestId('fallback-list')
    // Ollama is now the default, so it leaves the fallback list; Claude can follow it.
    expect(within(fallback).getAllByRole('checkbox').map((box) => box.nextElementSibling?.textContent)).toEqual(['Claude (Anthropic)', 'OpenAI'])
    await userEvent.click(within(fallback).getByLabelText('Claude (Anthropic)'))
    await userEvent.click(within(fallback).getByLabelText('OpenAI'))
    await userEvent.click(within(fallback).getByRole('button', { name: 'Move OpenAI up' }))

    const daily = screen.getByLabelText('Questions per day')
    await userEvent.clear(daily)
    await userEvent.type(screen.getByLabelText('Tokens per day'), '0')
    await userEvent.click(screen.getByLabelText('Try fallback providers when the default one fails'))
    await userEvent.click(screen.getByRole('button', { name: 'Save settings' }))

    expect(await screen.findByText('AI settings saved.')).toBeInTheDocument()
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/ai/settings')[0])).toEqual({
      default_provider: 'ollama',
      fallback_providers: ['openai', 'claude'],
      fallback_enabled: false,
      daily_request_limit: null,
      monthly_request_limit: 1000,
      daily_token_limit: 0,
      monthly_token_limit: 3000000,
      max_output_tokens: 1024,
    })
    await waitFor(() =>
      expect(within(screen.getByTestId('ai-chain')).getAllByRole('listitem').map((item) => item.textContent)).toEqual(['Ollama (local)', 'Claude (Anthropic)']),
    )
  })

  it('warns when the feature is off and no provider is usable', async () => {
    api(({ method, path }) => (method === 'GET' && path === '/admin/ai/settings' ? ok(settings({ chain: [], feature_enabled: false })) : undefined))
    renderRoute('/admin/ai/settings', admin())
    expect(await screen.findByText('The AI assistant is turned off')).toBeInTheDocument()
    expect(screen.getByText(/No provider is usable/)).toBeInTheDocument()
  })
})

const usage: AdminAiUsage = {
  range: { from: '2026-11-10', to: '2026-12-09', timezone: 'Asia/Kolkata' },
  totals: {
    requests: 42,
    attempts: 45,
    succeeded: 40,
    failed: 5,
    fallback_attempts: 3,
    input_tokens: 12000,
    output_tokens: 8000,
    total_tokens: 20000,
    cost: 0.1234,
    currency: 'USD',
    users: 4,
  },
  by_provider: [
    { provider: 'claude', label: 'Claude (Anthropic)', attempts: 30, succeeded: 28, failed: 2, input_tokens: 9000, output_tokens: 6000, total_tokens: 15000, cost: 0.1234, cost_source: 'estimate', avg_latency_ms: 1800 },
    { provider: 'ollama', label: 'Ollama (local)', attempts: 15, succeeded: 12, failed: 3, input_tokens: 3000, output_tokens: 2000, total_tokens: 5000, cost: 0, cost_source: 'local', avg_latency_ms: 900 },
  ],
  errors: [{ error_code: 'timeout', total: 3 }],
  by_day: [
    { date: '2026-12-08', requests: 10, total_tokens: 5000 },
    { date: '2026-12-09', requests: 32, total_tokens: 15000 },
  ],
}

const userRow = (overrides: Partial<AdminAiUserUsage> = {}): AdminAiUserUsage => ({
  user: { uuid: 'u-1', name: 'Asha Verma', email: 'asha@example.com', phone: null },
  requests: 30,
  total_tokens: 15000,
  cost: 0.1,
  last_used_at: '2026-12-09T04:00:00+00:00',
  limit_overrides: { daily_request_limit: null, monthly_request_limit: null, daily_token_limit: null, monthly_token_limit: null },
  limits: { daily_request_limit: 50, monthly_request_limit: 1000, daily_token_limit: null, monthly_token_limit: 3000000 },
  external_consent_at: null,
  ...overrides,
})

describe('Super Admin: AI usage', () => {
  it('shows totals, providers, errors and day-wise usage for the last 30 days', async () => {
    const fetchMock = api(({ method, path }) => {
      if (method === 'GET' && path === '/admin/ai/usage') return ok(usage)
      if (method === 'GET' && path === '/admin/ai/usage/users') return ok(paged([userRow()]))
    })
    renderRoute('/admin/ai/usage', admin())

    const totals = await screen.findByTestId('usage-totals')
    expect(totals).toHaveTextContent('42')
    expect(totals).toHaveTextContent('40 answered · 5 failed · 3 fallback attempts')
    expect(totals).toHaveTextContent('20,000')
    expect(totals).toHaveTextContent('$0.1234')
    const request = calls(fetchMock, 'GET', '/admin/ai/usage')[0].url.searchParams
    expect([request.get('from'), request.get('to')]).toEqual(['2026-11-10', '2026-12-09'])

    const table = screen.getByTestId('provider-table')
    const rows = within(table).getAllByRole('row')
    expect(rows[1]).toHaveTextContent('Claude (Anthropic)')
    expect(rows[1]).toHaveTextContent('estimate')
    expect(rows[2]).toHaveTextContent('local · free')
    expect(screen.getByTestId('usage-errors')).toHaveTextContent('The AI provider took too long to answer.3')
    // The shared bar chart: named by its caption, one data-table row per day (plus the header row).
    const chart = within(screen.getByTestId('usage-chart')).getByRole('figure', { name: 'Questions per day; highest 32' })
    expect(within(chart).getAllByRole('row')).toHaveLength(3)
    // Counts only: there is no conversation text anywhere on the page.
    expect(screen.getByText('Usage records hold counts only, never the text of questions or answers.')).toBeInTheDocument()
  })

  it('edits a user’s limits inline (empty = platform default)', async () => {
    const fetchMock = api(({ method, path }) => {
      if (method === 'GET' && path === '/admin/ai/usage') return ok(usage)
      if (method === 'GET' && path === '/admin/ai/usage/users') return ok(paged([userRow()]))
      if (method === 'PUT' && path === '/admin/ai/users/u-1/limits') return ok(userRow({ limit_overrides: { daily_request_limit: 5, monthly_request_limit: null, daily_token_limit: null, monthly_token_limit: null } }))
    })
    renderRoute('/admin/ai/usage', admin())

    const user = await screen.findByTestId('usage-user')
    expect(within(user).getByTestId('user-limits')).toHaveTextContent('Limits: 50/day, 1,000/month · tokens No limit/day, 30,00,000/month')
    await userEvent.click(within(user).getByRole('button', { name: 'Edit limits for Asha Verma' }))
    const form = within(user).getByTestId('limits-form')
    await userEvent.type(within(form).getByLabelText('Questions per day'), '5')
    await userEvent.click(within(form).getByRole('button', { name: 'Save limits' }))

    await waitFor(() => expect(within(user).queryByTestId('limits-form')).toBeNull())
    expect(bodyOf(calls(fetchMock, 'PUT', '/admin/ai/users/u-1/limits')[0])).toEqual({
      daily_request_limit: 5,
      monthly_request_limit: null,
      daily_token_limit: null,
      monthly_token_limit: null,
    })
  })
})
