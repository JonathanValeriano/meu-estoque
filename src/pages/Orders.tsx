import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { toast } from 'sonner'
import { motion } from 'framer-motion'
import { CalendarClock, KanbanSquare, List, Plus, ShoppingBag, SlidersHorizontal } from 'lucide-react'
import { useOrg } from '@/features/auth/AuthProvider'
import { useCustomers, useOrders } from '@/lib/queries'
import { canTransition, CHANNELS, isLate, STATUS_FLOW, STATUS_LABEL } from '@/lib/business'
import { formatDate, formatMoney, isoDay } from '@/lib/format'
import { explainError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { Order, OrderStatus } from '@/lib/types'
import { PageHeader } from '@/components/layout/PageHeader'
import { BottomSearch } from '@/components/layout/BottomSearch'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { ListSkeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { Chip, StatusBadge } from '@/components/shared'
import { cn } from '@/lib/utils'

type SortKey = 'recent' | 'old' | 'total' | 'delivery'

export function useChangeStatus(orgId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, to, note }: { id: string; to: OrderStatus; note?: string }) => {
      const { error } = await supabase.rpc('change_order_status', {
        p_order: id,
        p_to: to,
        p_note: note ?? null,
      })
      if (error) throw error
    },
    onSuccess: (_d, v) => {
      void qc.invalidateQueries({ queryKey: ['orders', orgId] })
      void qc.invalidateQueries({ queryKey: ['order', orgId, v.id] })
      void qc.invalidateQueries({ queryKey: ['products', orgId] })
      void qc.invalidateQueries({ queryKey: ['movements', orgId] })
      void qc.invalidateQueries({ queryKey: ['dashboard', orgId] })
      toast.success(`Pedido → ${STATUS_LABEL[v.to]}`)
    },
    onError: (e) => toast.error(explainError(e)),
  })
}

export default function Orders() {
  const { orgId } = useOrg()
  const nav = useNavigate()
  const [sp, setSp] = useSearchParams()
  const { data: orders, isLoading, error, refetch } = useOrders(orgId)
  const { data: customers = [] } = useCustomers(orgId)
  const [view, setView] = useState<'list' | 'kanban'>(
    () => (localStorage.getItem('estoq-orders-view') as 'list' | 'kanban') || 'list',
  )
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<SortKey>('recent')
  const [showFilters, setShowFilters] = useState(false)
  const [channel, setChannel] = useState('')
  const [customer, setCustomer] = useState('')
  const [period, setPeriod] = useState('')
  const status = sp.get('status') as OrderStatus | null
  const late = sp.get('atrasados') === '1'
  const today = isoDay()

  const setStatus = (s: OrderStatus | null) => {
    const n = new URLSearchParams(sp)
    if (s) n.set('status', s)
    else n.delete('status')
    n.delete('atrasados')
    setSp(n, { replace: true })
  }
  const setViewP = (v: 'list' | 'kanban') => {
    setView(v)
    localStorage.setItem('estoq-orders-view', v)
  }

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase().replace('#', '')
    const since = period ? isoDay(new Date(Date.now() - Number(period) * 864e5)) : ''
    const list = (orders ?? []).filter(
      (o) =>
        (view === 'kanban' || !status || o.status === status) &&
        (!late || isLate(o, today)) &&
        (!channel || o.channel === channel) &&
        (!customer || o.customer_id === customer) &&
        (!since || o.created_at.slice(0, 10) >= since) &&
        (!term || String(o.number) === term || (o.customers?.name ?? '').toLowerCase().includes(term)),
    )
    const by: Record<SortKey, (a: Order, b: Order) => number> = {
      recent: (a, b) => b.created_at.localeCompare(a.created_at),
      old: (a, b) => a.created_at.localeCompare(b.created_at),
      total: (a, b) => b.total - a.total,
      delivery: (a, b) => (a.delivery_date ?? '9999').localeCompare(b.delivery_date ?? '9999'),
    }
    return [...list].sort(by[sort])
  }, [orders, q, status, late, channel, customer, period, sort, view, today])

  const counts = useMemo(() => {
    const c: Partial<Record<OrderStatus, number>> = {}
    orders?.forEach((o) => (c[o.status] = (c[o.status] ?? 0) + 1))
    return c
  }, [orders])

  const newBtn = (
    <Button asChild>
      <Link to="/pedidos/novo">
        <Plus className="size-4" /> Novo pedido
      </Link>
    </Button>
  )

  return (
    <>
      <PageHeader
        title="Pedidos"
        subtitle={orders ? `${orders.length} no total` : undefined}
        actions={newBtn}
      />

      <div className="mb-3 flex items-center gap-2">
        <div className="flex flex-1 gap-2 overflow-x-auto scrollbar-none" data-no-swipe>
          {view === 'list' && (
            <>
              <Chip active={!status && !late} onClick={() => setStatus(null)}>
                Todos
              </Chip>
              {(['draft', 'confirmed', 'picking', 'shipped', 'delivered', 'cancelled'] as OrderStatus[]).map(
                (s) => (
                  <Chip key={s} active={status === s} onClick={() => setStatus(s)}>
                    {STATUS_LABEL[s]} <span className="tnum opacity-70">{counts[s] ?? 0}</span>
                  </Chip>
                ),
              )}
              {late && (
                <Chip active onClick={() => setStatus(null)}>
                  Atrasados ✕
                </Chip>
              )}
            </>
          )}
        </div>
        <Button
          variant="outline"
          size="icon"
          aria-label="Filtros"
          aria-expanded={showFilters}
          onClick={() => setShowFilters((s) => !s)}
        >
          <SlidersHorizontal className="size-5" />
        </Button>
        <div className="flex rounded-md border bg-card p-0.5" role="group" aria-label="Visualização">
          {(
            [
              ['list', List, 'Lista'],
              ['kanban', KanbanSquare, 'Kanban'],
            ] as const
          ).map(([k, I, l]) => (
            <button
              key={k}
              aria-label={l}
              aria-pressed={view === k}
              onClick={() => setViewP(k)}
              className={cn(
                'grid size-10 place-items-center rounded-[10px]',
                view === k ? 'bg-primary text-primary-foreground' : 'text-muted-foreground',
              )}
            >
              <I className="size-5" />
            </button>
          ))}
        </div>
      </div>

      {showFilters && (
        <motion.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          className="mb-3 grid gap-2 overflow-hidden sm:grid-cols-4"
        >
          <Select aria-label="Cliente" value={customer} onChange={(e) => setCustomer(e.target.value)}>
            <option value="">Todos os clientes</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>
          <Select aria-label="Canal" value={channel} onChange={(e) => setChannel(e.target.value)}>
            <option value="">Todos os canais</option>
            {CHANNELS.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
          <Select aria-label="Período" value={period} onChange={(e) => setPeriod(e.target.value)}>
            <option value="">Qualquer data</option>
            <option value="1">Hoje</option>
            <option value="7">Últimos 7 dias</option>
            <option value="30">Últimos 30 dias</option>
            <option value="90">Últimos 90 dias</option>
          </Select>
          <Select aria-label="Ordenar" value={sort} onChange={(e) => setSort(e.target.value as SortKey)}>
            <option value="recent">Mais recentes</option>
            <option value="old">Mais antigos</option>
            <option value="total">Maior valor</option>
            <option value="delivery">Entrega mais próxima</option>
          </Select>
        </motion.div>
      )}

      <BottomSearch value={q} onChange={setQ} placeholder="Buscar por nº ou cliente" className="mb-4" />

      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <ListSkeleton />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={ShoppingBag}
          title={orders?.length ? 'Nenhum pedido com esses filtros' : 'Nenhum pedido ainda'}
          description={
            orders?.length
              ? 'Ajuste a busca ou limpe os filtros.'
              : 'Crie o primeiro pedido para começar a controlar suas vendas e o estoque.'
          }
          action={!orders?.length ? newBtn : undefined}
        />
      ) : view === 'kanban' ? (
        <Kanban orders={filtered} orgId={orgId} />
      ) : (
        <>
          {/* tabela (desktop) */}
          <div className="hidden overflow-hidden rounded-lg border bg-card shadow-soft lg:block">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Nº</th>
                  <th>Cliente</th>
                  <th>Status</th>
                  <th>Canal</th>
                  <th>Entrega</th>
                  <th className="px-4 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filtered.map((o) => (
                  <tr
                    key={o.id}
                    onClick={() => nav(`/pedidos/${o.id}`)}
                    className="cursor-pointer hover:bg-muted/50"
                  >
                    <td className="tnum px-4 py-3.5 font-bold">
                      <Link to={`/pedidos/${o.id}`} className="hover:underline">
                        #{o.number}
                      </Link>
                    </td>
                    <td className="font-medium">
                      {o.customers?.name ?? <span className="text-muted-foreground">Sem cliente</span>}
                    </td>
                    <td>
                      <StatusBadge status={o.status} />
                    </td>
                    <td className="text-muted-foreground">{o.channel ?? '—'}</td>
                    <td className={cn(isLate(o, today) && 'font-semibold text-destructive')}>
                      {formatDate(o.delivery_date)}
                    </td>
                    <td className="tnum px-4 text-right font-bold">{formatMoney(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* cards (mobile) */}
          <ul className="space-y-2.5 pb-24 lg:hidden">
            {filtered.map((o) => (
              <li key={o.id}>
                <OrderCard o={o} late={isLate(o, today)} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  )
}

function OrderCard({ o, late }: { o: Order; late?: boolean }) {
  return (
    <Link
      to={`/pedidos/${o.id}`}
      className="block rounded-lg border bg-card p-3.5 shadow-soft active:scale-[0.99]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="tnum text-sm font-bold">#{o.number}</p>
          <p className="truncate font-semibold">{o.customers?.name ?? 'Sem cliente'}</p>
        </div>
        <StatusBadge status={o.status} />
      </div>
      <div className="mt-2.5 flex items-center justify-between text-sm">
        <span
          className={cn(
            'inline-flex items-center gap-1 text-muted-foreground',
            late && 'font-semibold text-destructive',
          )}
        >
          <CalendarClock className="size-4" aria-hidden /> {formatDate(o.delivery_date)}
        </span>
        <span className="tnum text-base font-extrabold">{formatMoney(o.total)}</span>
      </div>
    </Link>
  )
}

function KCard({ o }: { o: Order }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: o.id,
    data: { status: o.status },
  })
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      style={{
        transform: transform ? `translate3d(${transform.x}px,${transform.y}px,0)` : undefined,
        opacity: isDragging ? 0.4 : 1,
        touchAction: 'none',
      }}
      className="cursor-grab"
    >
      <OrderCard o={o} />
    </div>
  )
}

function Column({ status, items }: { status: OrderStatus; items: Order[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <section
      ref={setNodeRef}
      aria-label={STATUS_LABEL[status]}
      className={cn(
        'flex w-72 shrink-0 flex-col rounded-lg bg-muted/60 p-2.5 transition-colors',
        isOver && 'bg-accent/30 ring-2 ring-accent',
      )}
    >
      <header className="mb-2 flex items-center justify-between px-1">
        <StatusBadge status={status} />{' '}
        <span className="tnum text-xs font-bold text-muted-foreground">
          {items.length} · {formatMoney(items.reduce((s, o) => s + o.total, 0))}
        </span>
      </header>
      <div className="min-h-24 space-y-2">
        {items.map((o) => (
          <KCard key={o.id} o={o} />
        ))}
      </div>
    </section>
  )
}

function Kanban({ orders, orgId }: { orders: Order[]; orgId: string }) {
  const change = useChangeStatus(orgId)
  const [active, setActive] = useState<Order | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  )
  const cols: OrderStatus[] = [...STATUS_FLOW, 'cancelled']
  const onEnd = (e: DragEndEvent) => {
    setActive(null)
    const to = e.over?.id as OrderStatus | undefined
    const o = orders.find((x) => x.id === e.active.id)
    if (!o || !to || o.status === to) return
    if (!canTransition(o.status, to))
      return void toast.error(`Não é possível ir de “${STATUS_LABEL[o.status]}” para “${STATUS_LABEL[to]}”.`)
    change.mutate({ id: o.id, to })
  }
  return (
    <DndContext
      sensors={sensors}
      onDragStart={(e) => setActive(orders.find((o) => o.id === e.active.id) ?? null)}
      onDragEnd={onEnd}
      onDragCancel={() => setActive(null)}
    >
      <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-28 sm:mx-0 sm:px-0" data-no-swipe>
        {cols.map((s) => (
          <Column key={s} status={s} items={orders.filter((o) => o.status === s)} />
        ))}
      </div>
      <DragOverlay>
        {active && (
          <div className="rotate-2 scale-105 shadow-float">
            <OrderCard o={active} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  )
}
