import { EventEmitter } from 'events'

export type KasafideRealtimeEvent = {
  collection: 'messages' | 'notifications' | 'viewing-requests' | 'payments' | 'users' | 'renter-preferences'
  operation: 'create' | 'update' | 'delete'
  userIds: string[]
  docId: string
  timestamp: number
}

const globalForRealtime = globalThis as unknown as {
  kasafideRealtimeBus?: EventEmitter
}

export const kasafideRealtimeBus =
  globalForRealtime.kasafideRealtimeBus ?? new EventEmitter()

kasafideRealtimeBus.setMaxListeners(300)

if (process.env.NODE_ENV !== 'production') {
  globalForRealtime.kasafideRealtimeBus = kasafideRealtimeBus
}

export function extractRelId(value: unknown): string {
  if (!value) return ''
  if (typeof value === 'object' && 'id' in value) {
    return String((value as { id: string | number }).id)
  }
  return String(value)
}

export function publishKasafideRealtime(event: KasafideRealtimeEvent) {
  kasafideRealtimeBus.emit('change', event)
}
