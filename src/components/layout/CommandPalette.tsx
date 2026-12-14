import { useEffect, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Boxes, FileText, Search, ShoppingBag, Users } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthProvider'
import { SIDEBAR } from './nav'

interface Hit {
  id: string
  label: string
  sub?: string
  to: string
  kind: 'p' | 'c' | 'o' | 'nav'
}

/** Busca global (Ctrl/Cmd+K): páginas, produtos, clientes e pedidos. */
export function CommandPalette({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
}) {
  const { org } = useAuth()
  const nav = useNavigate()
  const [q, setQ] = useState('')
  const [debounced, setDebounced] = useState('')
  const [sel, setSel] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 200)
    return () => clearTimeout(t)
  }, [q])

  const { data: remote = [] } = useQuery({
    queryKey: ['cmdk', org?.id, debounced],
    enabled: open && debounced.length >= 2 && !!org,
    queryFn: async (): Promise<Hit[]> => {
      const term = debounced.replace(/[%,()]/g, ' ')
      const like = `%${term}%`
      const num = Number(term.replace('#', ''))
      const [p, c, o] = await Promise.all([
        supabase
          .from('products')
          .select('id, name, sku')
          .eq('org_id', org!.id)
          .or(`name.ilike.${like},sku.ilike.${like},barcode.eq.${term}`)
          .limit(5),
        supabase
          .from('customers')
          .select('id, name, phone')
          .eq('org_id', org!.id)
          .ilike('name', like)
          .limit(5),
        Number.isInteger(num) && num > 0
          ? supabase.from('orders').select('id, number').eq('org_id', org!.id).eq('number', num).limit(3)
          : Promise.resolve({ data: [] }),
      ])
      return [
        ...(p.data ?? []).map((x) => ({
          id: x.id,
          label: x.name,
          sub: x.sku ?? 'Produto',
          to: `/estoque?q=${encodeURIComponent(x.name)}`,
          kind: 'p' as const,
        })),
        ...(c.data ?? []).map((x) => ({
          id: x.id,
          label: x.name,
          sub: 'Cliente',
          to: `/clientes?q=${encodeURIComponent(x.name)}`,
          kind: 'c' as const,
        })),
        ...(o.data ?? []).map((x) => ({
          id: x.id,
          label: `Pedido #${x.number}`,
          sub: 'Pedido',
          to: `/pedidos/${x.id}`,
          kind: 'o' as const,
        })),
      ]
    },
  })

  const pages: Hit[] = SIDEBAR.filter((s) => s.label.toLowerCase().includes(q.toLowerCase())).map((s) => ({
    id: s.to,
    label: s.label,
    sub: 'Ir para',
    to: s.to,
    kind: 'nav',
  }))
  const hits = [...pages, ...remote]
  const go = (h: Hit) => {
    onOpenChange(false)
    setQ('')
    nav(h.to)
  }
  const Icon = { p: Boxes, c: Users, o: ShoppingBag, nav: FileText }

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[70] bg-overlay backdrop-blur-[2px]" />
        <Dialog.Content
          className="fixed left-1/2 top-[12vh] z-[71] w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border bg-card shadow-float"
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault()
              setSel((s) => Math.min(s + 1, hits.length - 1))
            }
            if (e.key === 'ArrowUp') {
              e.preventDefault()
              setSel((s) => Math.max(s - 1, 0))
            }
            if (e.key === 'Enter' && hits[sel]) go(hits[sel])
          }}
        >
          <Dialog.Title className="sr-only">Busca global</Dialog.Title>
          <Dialog.Description className="sr-only">
            Busque páginas, produtos, clientes e pedidos
          </Dialog.Description>
          <div className="flex items-center gap-3 border-b px-4">
            <Search className="size-5 text-muted-foreground" aria-hidden />
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value)
                setSel(0)
              }}
              placeholder="Buscar produto, cliente, nº do pedido…"
              aria-label="Buscar"
              className="h-14 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
            />
            <kbd className="rounded border px-1.5 py-0.5 text-[11px] text-muted-foreground">Esc</kbd>
          </div>
          <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
            {hits.length === 0 && (
              <li className="px-3 py-8 text-center text-sm text-muted-foreground">
                {debounced.length < 2 ? 'Digite ao menos 2 letras.' : 'Nada encontrado.'}
              </li>
            )}
            {hits.map((h, i) => {
              const I = Icon[h.kind]
              return (
                <li key={h.kind + h.id} role="option" aria-selected={i === sel}>
                  <button
                    onMouseEnter={() => setSel(i)}
                    onClick={() => go(h)}
                    className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-left ${i === sel ? 'bg-muted' : ''}`}
                  >
                    <I className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="flex-1 truncate font-medium">{h.label}</span>
                    <span className="text-xs text-muted-foreground">{h.sub}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
