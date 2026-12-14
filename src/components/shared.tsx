import { useId, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { Area, AreaChart, ResponsiveContainer } from 'recharts'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { STATUS_LABEL, STATUS_TONE } from '@/lib/business'
import { formatPercent } from '@/lib/format'
import type { OrderStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

export const StatusBadge = ({ status }: { status: OrderStatus }) => (
  <Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>
)

export function Kpi({
  label,
  value,
  delta,
  spark,
  tone = 'default',
  hint,
  to,
}: {
  label: string
  value: string
  delta?: number | null
  spark?: number[]
  tone?: 'default' | 'hero' | 'warn'
  hint?: string
  to?: () => void
}) {
  const up = (delta ?? 0) >= 0
  const gid = `sp${useId().replace(/:/g, '')}`
  const Wrapper = to ? 'button' : 'div'
  return (
    <Wrapper
      onClick={to}
      className={cn(
        'relative flex min-h-[132px] flex-col justify-between overflow-hidden rounded-lg border p-4 text-left shadow-soft transition-transform',
        to && 'active:scale-[0.98]',
        tone === 'hero' && 'border-transparent bg-sidebar text-sidebar-foreground',
        tone === 'warn' && 'border-warning/40 bg-warning-soft',
        tone === 'default' && 'bg-card',
      )}
    >
      <p
        className={cn(
          'text-xs font-semibold uppercase tracking-wide',
          tone === 'hero' ? 'text-sidebar-muted' : 'text-muted-foreground',
        )}
      >
        {label}
      </p>
      <div className="flex items-end justify-between gap-2">
        <div>
          <p
            className={cn(
              'tnum whitespace-nowrap font-extrabold leading-none tracking-tight',
              tone === 'hero' ? 'text-[1.9rem] sm:text-3xl' : 'text-[1.35rem] sm:text-3xl',
            )}
          >
            {value}
          </p>
          <div className="mt-2 flex h-5 items-center gap-1.5 text-xs font-semibold">
            {delta != null ? (
              <span
                className={cn(
                  'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5',
                  up
                    ? tone === 'hero'
                      ? 'bg-accent text-accent-foreground'
                      : 'bg-success-soft text-success'
                    : 'bg-destructive-soft text-destructive',
                )}
              >
                {up ? (
                  <ArrowUpRight className="size-3" aria-hidden />
                ) : (
                  <ArrowDownRight className="size-3" aria-hidden />
                )}
                {formatPercent(delta)}
              </span>
            ) : hint ? (
              <span className={tone === 'hero' ? 'text-sidebar-muted' : 'text-muted-foreground'}>{hint}</span>
            ) : null}
            {delta != null && (
              <span className={tone === 'hero' ? 'text-sidebar-muted' : 'text-muted-foreground'}>
                vs. período anterior
              </span>
            )}
          </div>
        </div>
        {spark && spark.length > 1 && (
          <div className="h-12 w-24 shrink-0" aria-hidden>
            <ResponsiveContainer>
              <AreaChart
                data={spark.map((v, i) => ({ i, v }))}
                margin={{ top: 4, bottom: 0, left: 0, right: 0 }}
              >
                <defs>
                  <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="0%"
                      stopColor={tone === 'hero' ? 'var(--accent)' : 'var(--primary)'}
                      stopOpacity={0.45}
                    />
                    <stop
                      offset="100%"
                      stopColor={tone === 'hero' ? 'var(--accent)' : 'var(--primary)'}
                      stopOpacity={0}
                    />
                  </linearGradient>
                </defs>
                <Area
                  type="monotone"
                  dataKey="v"
                  stroke={tone === 'hero' ? 'var(--accent)' : 'var(--primary)'}
                  strokeWidth={2}
                  fill={`url(#${gid})`}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </Wrapper>
  )
}

/** Confirmação para ações destrutivas. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirmar',
  onConfirm,
  danger,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description: string
  confirmLabel?: string
  onConfirm: () => Promise<unknown> | void
  danger?: boolean
}) {
  const [busy, setBusy] = useState(false)
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-overlay" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[81] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-5 shadow-float">
          <Dialog.Title className="text-lg font-bold">{title}</Dialog.Title>
          <Dialog.Description className="mt-1.5 text-sm text-muted-foreground">
            {description}
          </Dialog.Description>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              Voltar
            </Button>
            <Button
              variant={danger ? 'destructive' : 'default'}
              loading={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await onConfirm()
                  onOpenChange(false)
                } finally {
                  setBusy(false)
                }
              }}
            >
              {confirmLabel}
            </Button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

export const Chip = ({
  active,
  children,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { active?: boolean }) => (
  <button
    {...p}
    aria-pressed={active}
    className={cn(
      'inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold transition-colors',
      active
        ? 'border-transparent bg-primary text-primary-foreground'
        : 'bg-card text-muted-foreground hover:bg-muted',
      p.className,
    )}
  >
    {children}
  </button>
)
