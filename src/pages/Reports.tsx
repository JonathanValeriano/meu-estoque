import { useState } from 'react'
import { Download } from 'lucide-react'
import { useOrg } from '@/features/auth/AuthProvider'
import { useMovements, useProducts, useProfiles, useReport } from '@/lib/queries'
import { downloadCsv } from '@/lib/csv'
import { addDays, formatDateTime, formatMoney, formatNumber, isoDay } from '@/lib/format'
import { MOVEMENT_LABEL } from '@/lib/business'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ListSkeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { Chip } from '@/components/shared'
import { cn } from '@/lib/utils'

type Kind = 'day' | 'product' | 'customer' | 'stock' | 'movements'
const KINDS: [Kind, string][] = [
  ['day', 'Vendas por período'],
  ['product', 'Por produto'],
  ['customer', 'Por cliente'],
  ['stock', 'Posição de estoque'],
  ['movements', 'Movimentações'],
]

export default function Reports() {
  const { orgId } = useOrg()
  const [kind, setKind] = useState<Kind>('day')
  const [from, setFrom] = useState(isoDay(addDays(new Date(), -29)))
  const [to, setTo] = useState(isoDay())
  const sales = kind === 'day' || kind === 'product' || kind === 'customer'
  return (
    <>
      <PageHeader title="Relatórios" />
      <div className="mb-3 flex gap-2 overflow-x-auto scrollbar-none" data-no-swipe>
        {KINDS.map(([k, l]) => (
          <Chip key={k} active={kind === k} onClick={() => setKind(k)}>
            {l}
          </Chip>
        ))}
      </div>
      {sales && (
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <label className="text-sm font-semibold">
            De
            <Input
              type="date"
              value={from}
              max={to}
              onChange={(e) => setFrom(e.target.value)}
              className="mt-1 w-44"
            />
          </label>
          <label className="text-sm font-semibold">
            Até
            <Input
              type="date"
              value={to}
              min={from}
              onChange={(e) => setTo(e.target.value)}
              className="mt-1 w-44"
            />
          </label>
        </div>
      )}
      {sales && <SalesReport orgId={orgId} kind={kind as 'day'} from={from} to={to} />}
      {kind === 'stock' && <StockReport orgId={orgId} />}
      {kind === 'movements' && <MovementsReport orgId={orgId} />}
    </>
  )
}

function Table({ head, rows, right = [] }: { head: string[]; rows: React.ReactNode[][]; right?: number[] }) {
  return (
    <div className="overflow-x-auto rounded-lg border bg-card shadow-soft" data-no-swipe>
      <table className="w-full min-w-[480px] text-sm">
        <thead className="bg-muted/60 text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            {head.map((h, i) => (
              <th key={h} className={cn('px-4 py-3', right.includes(i) ? 'text-right' : 'text-left')}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j} className={cn('px-4 py-2.5', right.includes(j) && 'tnum text-right')}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function SalesReport({
  orgId,
  kind,
  from,
  to,
}: {
  orgId: string
  kind: 'day' | 'product' | 'customer'
  from: string
  to: string
}) {
  const { data, isLoading, error, refetch } = useReport(orgId, from, to, kind)
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />
  if (isLoading) return <ListSkeleton rows={5} />
  if (!data?.length)
    return (
      <EmptyState
        title="Sem vendas no período"
        description="Pedidos confirmados (ou além) entram neste relatório."
      />
    )
  const total = data.reduce((s, r) => s + Number(r.revenue), 0)
  const label = { day: 'Dia', product: 'Produto', customer: 'Cliente' }[kind]
  return (
    <div className="space-y-3 pb-28">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Total: <b className="tnum text-base text-foreground">{formatMoney(total)}</b>
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadCsv(
              `vendas-por-${kind}.csv`,
              [label, 'Pedidos', 'Quantidade', 'Faturamento'],
              data.map((r) => [r.label, r.orders, r.quantity, r.revenue]),
            )
          }
        >
          <Download className="size-4" /> CSV
        </Button>
      </div>
      <Table
        head={[label, 'Pedidos', 'Qtd.', 'Faturamento']}
        right={[1, 2, 3]}
        rows={data.map((r) => [
          r.label,
          r.orders,
          formatNumber(Number(r.quantity), 3),
          <b key="r">{formatMoney(Number(r.revenue))}</b>,
        ])}
      />
    </div>
  )
}

function StockReport({ orgId }: { orgId: string }) {
  const { data, isLoading, error, refetch } = useProducts(orgId)
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />
  if (isLoading) return <ListSkeleton rows={5} />
  const rows = (data ?? []).filter((p) => p.active)
  if (!rows.length) return <EmptyState title="Sem produtos" />
  const value = rows.reduce((s, p) => s + Math.max(0, Number(p.stock)) * Number(p.cost), 0)
  return (
    <div className="space-y-3 pb-28">
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Valor em estoque (custo): <b className="tnum text-base text-foreground">{formatMoney(value)}</b>
        </p>
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadCsv(
              'posicao-estoque.csv',
              ['Produto', 'SKU', 'Unidade', 'Saldo', 'Mínimo', 'Custo', 'Valor em estoque'],
              rows.map((p) => [
                p.name,
                p.sku,
                p.unit,
                p.stock,
                p.min_stock,
                p.cost,
                Math.max(0, Number(p.stock)) * Number(p.cost),
              ]),
            )
          }
        >
          <Download className="size-4" /> CSV
        </Button>
      </div>
      <Table
        head={['Produto', 'Saldo', 'Mínimo', 'Custo', 'Valor']}
        right={[1, 2, 3, 4]}
        rows={rows.map((p) => [
          p.name,
          <b key="s" className={Number(p.stock) < Number(p.min_stock) ? 'text-warning' : ''}>
            {formatNumber(Number(p.stock), 3)} {p.unit}
          </b>,
          formatNumber(Number(p.min_stock), 3),
          formatMoney(Number(p.cost)),
          formatMoney(Math.max(0, Number(p.stock)) * Number(p.cost)),
        ])}
      />
    </div>
  )
}

function MovementsReport({ orgId }: { orgId: string }) {
  const { data, isLoading, error, refetch } = useMovements(orgId, { limit: 1000 })
  const { data: profiles = {} } = useProfiles(orgId)
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />
  if (isLoading) return <ListSkeleton rows={5} />
  if (!data?.length) return <EmptyState title="Sem movimentações" />
  return (
    <div className="space-y-3 pb-28">
      <div className="flex justify-end">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            downloadCsv(
              'movimentacoes.csv',
              ['Data', 'Produto', 'Tipo', 'Quantidade', 'Saldo após', 'Motivo', 'Usuário'],
              data.map((m) => [
                formatDateTime(m.created_at),
                m.products?.name,
                MOVEMENT_LABEL[m.type],
                m.quantity,
                m.balance_after,
                m.reason,
                m.user_id ? profiles[m.user_id] : '',
              ]),
            )
          }
        >
          <Download className="size-4" /> CSV (últimas 1000)
        </Button>
      </div>
      <Table
        head={['Data', 'Produto', 'Tipo', 'Qtd.', 'Motivo']}
        right={[3]}
        rows={data.slice(0, 200).map((m) => [
          formatDateTime(m.created_at),
          m.products?.name,
          MOVEMENT_LABEL[m.type],
          <b key="q" className={Number(m.quantity) > 0 ? 'text-success' : 'text-destructive'}>
            {formatNumber(Number(m.quantity), 3)}
          </b>,
          m.reason,
        ])}
      />
    </div>
  )
}
