import { cn } from '@/lib/utils'

export function Logo({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2.5 font-extrabold tracking-tight', className)}>
      <img src="/favicon.svg" alt="" className="size-8 rounded-[10px]" />
      {!compact && <span className="text-lg">Estoq</span>}
    </span>
  )
}
