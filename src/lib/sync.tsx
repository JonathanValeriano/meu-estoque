import { useEffect, useState, useSyncExternalStore } from 'react'
import { useIsFetching, useIsMutating, useQueryClient } from '@tanstack/react-query'
import { supabase } from './supabase'

export const useOnline = () =>
  useSyncExternalStore(
    (cb) => {
      window.addEventListener('online', cb)
      window.addEventListener('offline', cb)
      return () => {
        window.removeEventListener('online', cb)
        window.removeEventListener('offline', cb)
      }
    },
    () => navigator.onLine,
    () => true,
  )

export type SyncState = 'online' | 'syncing' | 'offline'

export function useSyncState(): SyncState {
  const online = useOnline()
  const busy = useIsFetching() + useIsMutating() > 0
  return !online ? 'offline' : busy ? 'syncing' : 'online'
}

const TABLE_KEYS: Record<string, string[]> = {
  orders: ['orders', 'order', 'dashboard', 'customer-stats', 'report'],
  order_items: ['order', 'orders'],
  products: ['products', 'dashboard', 'no-turnover'],
  stock_movements: ['movements', 'products', 'dashboard'],
  customers: ['customers'],
}

/** Realtime: qualquer mudança da organização invalida os caches afetados em todos os aparelhos. */
export function useRealtime(orgId: string | undefined) {
  const qc = useQueryClient()
  const [status, setStatus] = useState<string>('connecting')
  useEffect(() => {
    if (!orgId) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const pending = new Set<string>()
    const flush = () => {
      pending.forEach((k) => void qc.invalidateQueries({ queryKey: [k] }))
      pending.clear()
    }
    const ch = supabase.channel(`org:${orgId}`)
    for (const table of Object.keys(TABLE_KEYS)) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table, filter: `org_id=eq.${orgId}` }, () => {
        TABLE_KEYS[table].forEach((k) => pending.add(k))
        clearTimeout(timer)
        timer = setTimeout(flush, 250) // agrupa rajadas de eventos
      })
    }
    ch.subscribe((s) => setStatus(s))
    const onBack = () => void qc.invalidateQueries()
    window.addEventListener('online', onBack)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('online', onBack)
      void supabase.removeChannel(ch)
    }
  }, [orgId, qc])
  return status
}
