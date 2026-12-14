import type Echo from 'laravel-echo'
import { apiRaw } from '@/lib/api/client'
import { setSocketId } from '@/lib/api/socket'

/**
 * Real-time connection (Phase 14, D1): laravel-echo + pusher-js against the
 * self-hosted Laravel Reverb server. Loaded (its own chunk) and connected on first use; private
 * channels are authorised by `POST /api/v1/broadcasting/auth` through the API
 * client (cookie session + CSRF). Without `VITE_REVERB_APP_KEY` real-time is
 * simply off and the open conversation is refreshed by polling instead.
 */

type Listener = (status: RealtimeStatus) => void
export type RealtimeStatus = 'off' | 'connecting' | 'connected' | 'disconnected'

interface RealtimeConfig {
  key: string
  host: string
  port: number
  tls: boolean
}

let echo: Echo<'reverb'> | null = null
let loading: Promise<Echo<'reverb'> | null> | null = null
/** Bumped on disconnect so a connection still loading is thrown away. */
let generation = 0
let status: RealtimeStatus = 'off'
let everConnected = false
const listeners = new Set<Listener>()
const reconnectListeners = new Set<() => void>()
/** Tests can switch real-time on with a fake connection factory. */
let factory: ((config: RealtimeConfig) => Echo<'reverb'>) | null = null

function readConfig(): RealtimeConfig | null {
  const env = import.meta.env
  // Never in unit tests: they would try to open a socket.
  if (env.MODE === 'test' && factory === null) return null
  const key = env.VITE_REVERB_APP_KEY?.trim()
  if (!key) return null
  const scheme = env.VITE_REVERB_SCHEME?.trim() || 'http'
  const port = Number(env.VITE_REVERB_PORT) || (scheme === 'https' ? 443 : 80)
  const host = env.VITE_REVERB_HOST?.trim() || (typeof window !== 'undefined' ? window.location.hostname : 'localhost')
  return { key, host, port, tls: scheme === 'https' }
}

export function realtimeConfigured(): boolean {
  return readConfig() !== null
}

function setStatus(next: RealtimeStatus) {
  if (next === status) return
  const reconnected = next === 'connected' && everConnected
  if (next === 'connected') everConnected = true
  status = next
  listeners.forEach((listener) => listener(next))
  // After a drop the server may have sent events we missed: listeners catch up from the database.
  if (reconnected) reconnectListeners.forEach((listener) => listener())
}

async function create(config: RealtimeConfig): Promise<Echo<'reverb'>> {
  if (factory) return factory(config)
  const [{ default: EchoClass }, { default: Pusher }] = await Promise.all([import('laravel-echo'), import('pusher-js')])
  return new EchoClass({
    broadcaster: 'reverb',
    key: config.key,
    wsHost: config.host,
    wsPort: config.port,
    wssPort: config.port,
    forceTLS: config.tls,
    enabledTransports: ['ws', 'wss'],
    Pusher,
    channelAuthorization: {
      customHandler: ({ socketId, channelName }, callback) => {
        apiRaw<{ auth: string; channel_data?: string }>('/broadcasting/auth', {
          method: 'POST',
          body: { socket_id: socketId, channel_name: channelName },
        })
          .then((data) => callback(null, data))
          .catch((error: unknown) => callback(error instanceof Error ? error : new Error('auth_failed'), null))
      },
    },
  })
}

function wire(instance: Echo<'reverb'>) {
  const connector = instance.connector as { onConnectionChange?: (cb: (s: string) => void) => () => void }
  connector.onConnectionChange?.((state) => {
    if (echo !== instance) return
    if (state === 'connected') {
      setSocketId(instance.socketId() ?? null)
      setStatus('connected')
    } else if (state === 'connecting' || state === 'reconnecting') {
      setStatus('connecting')
    } else {
      setSocketId(null)
      setStatus('disconnected')
    }
  })
}

/** The shared connection, loaded and created on first use; null when real-time is off. */
export function connectRealtime(): Promise<Echo<'reverb'> | null> {
  if (echo) return Promise.resolve(echo)
  if (loading) return loading
  const config = readConfig()
  if (!config) return Promise.resolve(null)
  const mine = generation
  setStatus('connecting')
  loading = create(config)
    .then((instance) => {
      if (mine !== generation) {
        instance.disconnect()
        return null
      }
      echo = instance
      wire(instance)
      return instance
    })
    .catch(() => {
      if (mine === generation) setStatus('off')
      return null
    })
    .finally(() => {
      if (mine === generation) loading = null
    })
  return loading
}

/** Closes the connection (sign-out): channels are left and the socket id forgotten. */
export function disconnectRealtime(): void {
  if (echo) {
    try {
      echo.leaveAllChannels()
      echo.disconnect()
    } catch {
      // Already closed.
    }
  }
  echo = null
  loading = null
  generation += 1
  everConnected = false
  setSocketId(null)
  setStatus('off')
}

export function getRealtimeStatus(): RealtimeStatus {
  return status
}

export function subscribeRealtimeStatus(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Called after the connection comes back (not on the first connect). */
export function onRealtimeReconnect(listener: () => void): () => void {
  reconnectListeners.add(listener)
  return () => reconnectListeners.delete(listener)
}

export type EventHandlers = Record<string, (payload: never) => void>

/**
 * Listens to events on a private channel (`user.{uuid}` / `conversation.{uuid}`;
 * the `private-` prefix is added by Echo). Event names are the server's
 * `broadcastAs` names, listened to with a leading dot. Returns the cleanup.
 */
export function listenPrivate(channel: string, handlers: EventHandlers): () => void {
  let stopped = false
  let cleanup: (() => void) | null = null
  void connectRealtime().then((connection) => {
    if (!connection || stopped) return
    const subscription = connection.private(channel)
    const names = Object.keys(handlers)
    for (const name of names) subscription.listen(`.${name}`, handlers[name] as (payload: unknown) => void)
    cleanup = () => {
      for (const name of names) subscription.stopListening(`.${name}`)
      connection.leave(channel)
    }
  })
  return () => {
    stopped = true
    cleanup?.()
  }
}

/** Test hook: a fake connection factory (null restores the default). */
export function setRealtimeFactoryForTests(next: ((config: RealtimeConfig) => Echo<'reverb'>) | null): void {
  disconnectRealtime()
  factory = next
}
