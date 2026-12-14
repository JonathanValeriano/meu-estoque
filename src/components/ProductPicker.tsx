import { useMemo, useRef, useState } from 'react'
import { Search } from 'lucide-react'
import type { Product } from '@/lib/types'
import { formatMoney, formatNumber } from '@/lib/format'
import { cn } from '@/lib/utils'

/** Autocomplete de produto (nome, SKU ou código de barras). Enter com código exato seleciona direto. */
export function ProductPicker({
  products,
  onPick,
  placeholder = 'Buscar produto por nome, SKU ou código…',
  autoFocus,
  exclude,
}: {
  products: Product[]
  onPick: (p: Product) => void
  placeholder?: string
  autoFocus?: boolean
  exclude?: string[]
}) {
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [sel, setSel] = useState(0)
  const ref = useRef<HTMLInputElement>(null)
  const results = useMemo(() => {
    const t = q.trim().toLowerCase()
    if (!t) return []
    return products
      .filter(
        (p) =>
          p.active &&
          !exclude?.includes(p.id) &&
          (p.name.toLowerCase().includes(t) || p.sku?.toLowerCase().includes(t) || p.barcode === t),
      )
      .slice(0, 8)
  }, [q, products, exclude])
  const pick = (p: Product) => {
    onPick(p)
    setQ('')
    setOpen(false)
    ref.current?.focus()
  }
  return (
    <div className="relative">
      <Search
        className="pointer-events-none absolute left-3.5 top-3.5 size-[18px] text-muted-foreground"
        aria-hidden
      />
      <input
        ref={ref}
        autoFocus={autoFocus}
        role="combobox"
        aria-expanded={open && results.length > 0}
        aria-controls="product-listbox"
        aria-label="Buscar produto"
        value={q}
        placeholder={placeholder}
        onChange={(e) => {
          setQ(e.target.value)
          setOpen(true)
          setSel(0)
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setSel((s) => Math.min(s + 1, results.length - 1))
          }
          if (e.key === 'ArrowUp') {
            e.preventDefault()
            setSel((s) => Math.max(s - 1, 0))
          }
          if (e.key === 'Enter') {
            e.preventDefault()
            const exact = results.find((p) => p.barcode === q.trim())
            const p = exact ?? results[sel]
            if (p) pick(p)
          }
          if (e.key === 'Escape') setOpen(false)
        }}
        className="h-11 w-full rounded-md border border-input bg-card pl-10 pr-3 text-base outline-none focus-visible:border-ring"
      />
      {open && results.length > 0 && (
        <ul
          id="product-listbox"
          role="listbox"
          className="absolute inset-x-0 top-12 z-30 max-h-72 overflow-y-auto rounded-lg border bg-card p-1 shadow-float"
        >
          {results.map((p, i) => (
            <li key={p.id} role="option" aria-selected={i === sel}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
                className={cn(
                  'flex min-h-12 w-full items-center justify-between gap-3 rounded-md px-3 text-left',
                  i === sel && 'bg-muted',
                )}
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">{p.name}</span>
                  <span className="text-xs text-muted-foreground">
                    {p.sku ?? 'sem SKU'} · saldo {formatNumber(p.stock, 3)} {p.unit}
                  </span>
                </span>
                <span className="tnum shrink-0 text-sm font-bold">{formatMoney(p.price)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
