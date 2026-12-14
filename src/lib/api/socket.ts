/**
 * The real-time socket id of this tab (Phase 14). Sent as `X-Socket-ID` so the
 * server can leave this tab out of events it sends "to others" (typing).
 */
let socketId: string | null = null

export function getSocketId(): string | null {
  return socketId
}

export function setSocketId(value: string | null): void {
  socketId = value
}
