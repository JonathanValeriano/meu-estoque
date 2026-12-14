import { Cloud, CloudOff, RefreshCw } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSyncState, type SyncState } from '@/lib/sync'

const META: Record<SyncState, { label: string; dot: string }> = {
  online: { label: 'Sincronizado', dot: 'bg-success' },
  syncing: { label: 'Sincronizando…', dot: 'bg-warning' },
  offline: { label: 'Offline', dot: 'bg-destructive' },
}

export function SyncIndicator({ className, showLabel = false }: { className?: string; showLabel?: boolean }) {
  const s = useSyncState()
  const m = META[s]
  const Icon = s === 'offline' ? CloudOff : s === 'syncing' ? RefreshCw : Cloud
  return (
    <span
      role="status"
      aria-live="polite"
      title={m.label}
      className={cn(
        'inline-flex h-9 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold text-muted-foreground',
        className,
      )}
    >
      <span className={cn('size-2 rounded-full', m.dot, s === 'syncing' && 'animate-pulse')} />
      <Icon className={cn('size-4', s === 'syncing' && 'animate-spin')} aria-hidden />
      <span className={showLabel ? '' : 'sr-only'}>{m.label}</span>
    </span>
  )
}

export function OfflineBanner() {
  const s = useSyncState()
  if (s !== 'offline') return null
  return (
    <div
      role="alert"
      className="no-print sticky top-0 z-[60] flex items-center justify-center gap-2 bg-warning-soft px-4 py-2 text-sm font-semibold text-warning"
    >
      <CloudOff className="size-4" aria-hidden /> Você está offline. Mostrando os últimos dados salvos;
      alterações exigem conexão.
    </div>
  )
}
