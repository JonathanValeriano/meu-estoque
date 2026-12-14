import { Search, X } from 'lucide-react'
import { motion, useTransform } from 'framer-motion'
import { cn } from '@/lib/utils'
import { useKeyboardOffset } from '@/hooks/use-gestures'

/**
 * Busca: inline no desktop; no mobile fica na zona do polegar, acima da pílula,
 * e sobe junto com o teclado virtual (estilo iOS).
 */
export function BottomSearch({
  value,
  onChange,
  placeholder = 'Buscar…',
  className,
}: {
  value: string
  onChange: (v: string) => void
  placeholder?: string
  className?: string
}) {
  const kb = useKeyboardOffset()
  const y = useTransform(kb, (v) => -v)
  const field = (
    <label className="relative flex items-center">
      <span className="sr-only">{placeholder}</span>
      <Search
        className="pointer-events-none absolute left-3.5 size-[18px] text-muted-foreground"
        aria-hidden
      />
      <input
        type="search"
        enterKeyHint="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-12 w-full rounded-full border bg-card pl-10 pr-10 text-base shadow-soft outline-none placeholder:text-muted-foreground focus-visible:border-ring lg:h-11 lg:rounded-md"
      />
      {value && (
        <button
          type="button"
          aria-label="Limpar busca"
          onClick={() => onChange('')}
          className="absolute right-1.5 grid size-9 place-items-center rounded-full text-muted-foreground"
        >
          <X className="size-4" />
        </button>
      )}
    </label>
  )
  return (
    <>
      <div className={cn('hidden lg:block', className)}>{field}</div>
      <motion.div
        data-no-print
        style={{ y, bottom: 'calc(5.5rem + var(--safe-bottom))' }}
        className="fixed inset-x-4 z-40 lg:hidden"
      >
        {field}
      </motion.div>
    </>
  )
}
