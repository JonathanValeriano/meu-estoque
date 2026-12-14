import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { motion } from 'framer-motion'
import { Check, Pencil, Printer, Trash2, XCircle } from 'lucide-react'
import { useOrg } from '@/features/auth/AuthProvider'
import { useOrder, useProfiles } from '@/lib/queries'
import { NEXT_ACTION_LABEL, nextStep, orderTotals, STATUS_FLOW, STATUS_LABEL } from '@/lib/business'
import { formatDate, formatDateTime, formatMoney, formatNumber } from '@/lib/format'
import { explainError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { ListSkeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/ui/states'
import { ConfirmDialog, StatusBadge } from '@/components/shared'
import { cn } from '@/lib/utils'
import { useChangeStatus } from './Orders'
import { Totals } from './OrderForm'

export default function OrderDetail() {
  const { id } = useParams()
  const { orgId, org, isAdmin } = useOrg()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useOrder(orgId, id)
  const { data: profiles = {} } = useProfiles(orgId)
  const change = useChangeStatus(orgId)
  const [cancelOpen, setCancelOpen] = useState(false)
  const [delOpen, setDelOpen] = useState(false)

  const del = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('orders').delete().eq('id', id!).eq('org_id', orgId)
      if (error) throw error
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['orders', orgId] })
      toast.success('Pedido excluído')
      nav('/pedidos', { replace: true })
    },
    onError: (e) => toast.error(explainError(e)),
  })

  if (isLoading)
    return (
      <>
        <PageHeader title="Pedido" back />
        <ListSkeleton rows={4} />
      </>
    )
  if (error || !data)
    return (
      <>
        <PageHeader title="Pedido" back />
        <ErrorState error={error} onRetry={() => refetch()} />
      </>
    )
  const { order: o, items, events } = data
  const next = nextStep(o.status)
  const closed = o.status === 'cancelled' || o.status === 'delivered'
  const t = orderTotals(
    items.map((i) => ({
      quantity: Number(i.quantity),
      unit_price: Number(i.unit_price),
      discount_pct: Number(i.discount_pct),
    })),
    Number(o.shipping),
  )
  const reached = o.status === 'cancelled' ? -1 : STATUS_FLOW.indexOf(o.status)

  return (
    <>
      <PageHeader
        title={`Pedido #${o.number}`}
        subtitle={`Criado em ${formatDateTime(o.created_at)}`}
        back
        actions={
          <>
            <Button variant="outline" onClick={() => window.print()}>
              <Printer className="size-4" /> Imprimir / PDF
            </Button>
            {o.status !== 'cancelled' && o.status !== 'delivered' && (
              <Button variant="outline" asChild>
                <Link to={`/pedidos/${o.id}/editar`}>
                  <Pencil className="size-4" /> Editar
                </Link>
              </Button>
            )}
          </>
        }
      />

      {/* cabeçalho exclusivo da impressão */}
      <div className="print-only mb-4 border-b pb-3">
        <p className="text-xl font-bold">{org.name}</p>
        <p>
          Pedido #{o.number} · {STATUS_LABEL[o.status]} · {formatDateTime(o.created_at)}
        </p>
      </div>

      <div className="grid gap-4 pb-36 lg:grid-cols-[1fr_340px] lg:pb-8">
        <div className="space-y-4">
          <Card data-no-print={undefined}>
            <CardContent>
              <ol className="flex items-center" aria-label="Progresso do pedido">
                {STATUS_FLOW.map((s, i) => {
                  const done = reached >= i
                  return (
                    <li key={s} className="flex flex-1 items-center last:flex-none">
                      <div className="flex flex-col items-center gap-1.5">
                        <motion.span
                          layout
                          animate={{ scale: reached === i ? 1.12 : 1 }}
                          className={cn(
                            'grid size-8 place-items-center rounded-full border-2 text-xs font-bold',
                            done
                              ? 'border-transparent bg-primary text-primary-foreground dark:bg-accent dark:text-accent-foreground'
                              : 'text-muted-foreground',
                          )}
                        >
                          {done && reached > i ? <Check className="size-4" strokeWidth={3} /> : i + 1}
                        </motion.span>
                        <span
                          className={cn(
                            'hidden text-[11px] font-semibold sm:block',
                            done ? 'text-foreground' : 'text-muted-foreground',
                          )}
                        >
                          {STATUS_LABEL[s]}
                        </span>
                      </div>
                      {i < STATUS_FLOW.length - 1 && (
                        <span
                          className={cn(
                            'mx-1 mb-5 h-0.5 flex-1 rounded sm:mb-6',
                            reached > i ? 'bg-primary dark:bg-accent' : 'bg-border',
                          )}
                        />
                      )}
                    </li>
                  )
                })}
              </ol>
              <p className="mt-3 flex items-center gap-2 text-sm sm:hidden">
                Status atual: <StatusBadge status={o.status} />
              </p>
              {o.status === 'cancelled' && (
                <p className="mt-3 flex items-center gap-2 text-sm font-semibold text-destructive">
                  <XCircle className="size-4" /> Pedido cancelado
                  {o.stock_reserved ? '' : ' — estoque estornado'}
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Itens</CardTitle>
            </CardHeader>
            <CardContent>
              <ul className="divide-y">
                {items.map((i) => (
                  <li key={i.id} className="flex items-center justify-between gap-3 py-2.5">
                    <div className="min-w-0">
                      <p className="truncate font-medium">{i.product_name}</p>
                      <p className="tnum text-xs text-muted-foreground">
                        {formatNumber(i.quantity, 3)} × {formatMoney(i.unit_price)}
                        {Number(i.discount_pct) > 0 && ` · −${i.discount_pct}%`}
                        {i.sku && ` · ${i.sku}`}
                      </p>
                    </div>
                    <p className="tnum font-bold">{formatMoney(i.total)}</p>
                  </li>
                ))}
              </ul>
              <div className="mt-3 border-t pt-3">
                <Totals t={t} />
              </div>
            </CardContent>
          </Card>

          <Card className="no-print">
            <CardHeader>
              <CardTitle>Linha do tempo e histórico</CardTitle>
            </CardHeader>
            <CardContent>
              <ol className="relative space-y-4 border-l-2 pl-5">
                {events.map((e) => (
                  <li key={e.id} className="relative">
                    <span className="absolute -left-[27px] top-1 size-3 rounded-full border-2 border-card bg-primary dark:bg-accent" />
                    <p className="text-sm font-semibold">
                      {e.kind === 'status' && e.to_status ? (
                        <>
                          Status: {e.from_status && <>{STATUS_LABEL[e.from_status]} → </>}
                          <b>{STATUS_LABEL[e.to_status]}</b>
                        </>
                      ) : (
                        (e.note ?? e.kind)
                      )}
                    </p>
                    {e.kind === 'status' && e.note && (
                      <p className="text-sm text-muted-foreground">“{e.note}”</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(e.created_at)} ·{' '}
                      {e.user_id ? (profiles[e.user_id] ?? 'Usuário') : 'Sistema'}
                    </p>
                  </li>
                ))}
              </ol>
            </CardContent>
          </Card>
        </div>

        <aside className="space-y-4">
          <Card>
            <CardContent className="space-y-2.5 text-sm">
              <Row k="Status" v={<StatusBadge status={o.status} />} />
              <Row k="Cliente" v={o.customers?.name ?? 'Sem cliente'} />
              {o.customers?.phone && <Row k="Telefone" v={o.customers.phone} />}
              {o.customers?.address && <Row k="Endereço" v={o.customers.address} />}
              <Row k="Canal" v={o.channel ?? '—'} />
              <Row k="Pagamento" v={o.payment_method ?? '—'} />
              <Row k="Entrega" v={formatDate(o.delivery_date)} />
              {o.notes && <Row k="Obs." v={o.notes} />}
            </CardContent>
          </Card>

          <div className="no-print hidden space-y-2 lg:block">
            {next && (
              <Button
                className="w-full"
                size="lg"
                loading={change.isPending}
                onClick={() => change.mutate({ id: o.id, to: next })}
              >
                {NEXT_ACTION_LABEL[next]}
              </Button>
            )}
            {!closed && (
              <Button className="w-full" variant="destructive-soft" onClick={() => setCancelOpen(true)}>
                <XCircle className="size-4" /> Cancelar pedido
              </Button>
            )}
            {isAdmin && (o.status === 'draft' || o.status === 'cancelled') && (
              <Button className="w-full" variant="ghost" onClick={() => setDelOpen(true)}>
                <Trash2 className="size-4" /> Excluir
              </Button>
            )}
          </div>
        </aside>
      </div>

      {/* ações fixas no mobile */}
      {(next || !closed) && (
        <div className="no-print glass fixed inset-x-0 bottom-0 z-40 border-t p-3 pb-[calc(0.75rem+var(--safe-bottom))] lg:hidden">
          <div className="mx-auto flex max-w-md gap-2">
            {!closed && (
              <Button
                variant="destructive-soft"
                size="icon"
                aria-label="Cancelar pedido"
                onClick={() => setCancelOpen(true)}
              >
                <XCircle className="size-5" />
              </Button>
            )}
            {next && (
              <Button
                className="flex-1"
                size="lg"
                loading={change.isPending}
                onClick={() => change.mutate({ id: o.id, to: next })}
              >
                {NEXT_ACTION_LABEL[next]}
              </Button>
            )}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        danger
        title={`Cancelar pedido #${o.number}?`}
        description={
          o.stock_reserved
            ? 'O estoque reservado será estornado automaticamente.'
            : 'O pedido será marcado como cancelado.'
        }
        confirmLabel="Cancelar pedido"
        onConfirm={() => change.mutateAsync({ id: o.id, to: 'cancelled' })}
      />
      <ConfirmDialog
        open={delOpen}
        onOpenChange={setDelOpen}
        danger
        title="Excluir pedido?"
        description="Essa ação não pode ser desfeita."
        confirmLabel="Excluir"
        onConfirm={() => del.mutateAsync()}
      />
    </>
  )
}

const Row = ({ k, v }: { k: string; v: React.ReactNode }) => (
  <div className="flex justify-between gap-4">
    <span className="text-muted-foreground">{k}</span>
    <span className="text-right font-medium">{v}</span>
  </div>
)
