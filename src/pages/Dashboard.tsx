import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertTriangle, Clock, PackageX } from 'lucide-react'
import { useOrg } from '@/features/auth/AuthProvider'
import { useDashboard } from '@/lib/queries'
import { pctChange, STATUS_LABEL } from '@/lib/business'
import { formatMoney, formatMoneyRound, formatNumber, formatShortDay } from '@/lib/format'
import type { OrderStatus } from '@/lib/types'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { Chip, Kpi, StatusBadge } from '@/components/shared'

const STATUS_COLOR: Record<OrderStatus, string> = {
  draft: 'var(--light-400)',
  confirmed: 'var(--primary-500)',
  picking: 'var(--warning)',
  shipped: 'var(--accent)',
  delivered: 'var(--success)',
  cancelled: 'var(--destructive)',
}

const Tip = ({
  active,
  payload,
  label,
  money,
}: {
  active?: boolean
  payload?: { value: number; name: string }[]
  label?: string
  money?: boolean
}) =>
  active && payload?.length ? (
    <div className="rounded-lg border bg-card px-3 py-2 text-xs shadow-float">
      <p className="mb-0.5 font-semibold">{label}</p>
      {payload.map((p) => (
        <p key={p.name} className="tnum text-muted-foreground">
          {p.name}:{' '}
          <b className="text-foreground">
            {money && p.name === 'Faturamento' ? formatMoney(p.value) : formatNumber(p.value)}
          </b>
        </p>
      ))}
    </div>
  ) : null

export default function Dashboard() {
  const { orgId, org } = useOrg()
  const nav = useNavigate()
  const [days, setDays] = useState(7)
  const { data, isLoading, error, refetch } = useDashboard(orgId, days)

  return (
    <>
      <PageHeader title="Início" subtitle={org.name} />
      <div className="mb-4 flex gap-2 overflow-x-auto scrollbar-none" data-no-swipe>
        {[7, 30, 90].map((d) => (
          <Chip key={d} active={days === d} onClick={() => setDays(d)}>
            {d} dias
          </Chip>
        ))}
      </div>

      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading || !data ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-[132px] rounded-lg" />
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
            <div className="col-span-2 lg:col-span-3 xl:col-span-2">
              <Kpi
                tone="hero"
                label={`Faturamento · ${days}d`}
                value={formatMoney(data.revenue, org.currency)}
                delta={pctChange(Number(data.revenue), Number(data.revenue_prev))}
                spark={data.series.map((s) => Number(s.revenue))}
                hint={`${data.orders_count} pedidos`}
              />
            </div>
            <Kpi
              label="Pedidos do dia"
              value={formatNumber(data.orders_today)}
              spark={data.series.map((s) => s.orders)}
              hint="criados hoje"
              to={() => nav('/pedidos')}
            />
            <Kpi
              label="Pendentes"
              value={formatNumber(data.pending)}
              hint="a processar"
              to={() => nav('/pedidos?status=confirmed')}
            />
            <Kpi
              tone={data.low_stock > 0 ? 'warn' : 'default'}
              label="Estoque baixo"
              value={formatNumber(data.low_stock)}
              hint="abaixo do mínimo"
              to={() => nav('/estoque?baixo=1')}
            />
            <Kpi
              label="Valor em estoque"
              value={formatMoneyRound(data.stock_value, org.currency)}
              hint="a preço de custo"
            />
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card className="xl:col-span-2">
              <CardHeader>
                <CardTitle>Faturamento e pedidos por dia</CardTitle>
              </CardHeader>
              <CardContent className="h-64">
                <ResponsiveContainer>
                  <AreaChart
                    data={data.series.map((s) => ({
                      ...s,
                      label: formatShortDay(s.day),
                      revenue: Number(s.revenue),
                    }))}
                    margin={{ left: -12, right: 4, top: 8 }}
                  >
                    <defs>
                      <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="var(--primary-500)" stopOpacity={0.35} />
                        <stop offset="100%" stopColor="var(--primary-500)" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} stroke="var(--border)" strokeDasharray="3 4" />
                    <XAxis
                      dataKey="label"
                      tickLine={false}
                      axisLine={false}
                      tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                      interval="preserveStartEnd"
                      minTickGap={24}
                    />
                    <YAxis
                      yAxisId="r"
                      tickLine={false}
                      axisLine={false}
                      width={52}
                      tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
                      tickFormatter={(v) => formatNumber(v)}
                    />
                    <Tooltip content={<Tip money />} cursor={{ stroke: 'var(--input)' }} />
                    <Area
                      yAxisId="r"
                      type="monotone"
                      name="Faturamento"
                      dataKey="revenue"
                      stroke="var(--primary-500)"
                      strokeWidth={2.5}
                      fill="url(#rev)"
                    />
                    <Area
                      yAxisId="r"
                      type="monotone"
                      name="Pedidos"
                      dataKey="orders"
                      stroke="var(--accent)"
                      strokeWidth={2}
                      fill="none"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Pedidos por status</CardTitle>
              </CardHeader>
              <CardContent>
                {Object.keys(data.by_status).length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">Sem pedidos no período.</p>
                ) : (
                  <div className="flex items-center gap-4">
                    <div className="size-32 shrink-0">
                      <ResponsiveContainer>
                        <PieChart>
                          <Pie
                            data={Object.entries(data.by_status).map(([k, v]) => ({
                              name: STATUS_LABEL[k as OrderStatus],
                              v,
                              k,
                            }))}
                            dataKey="v"
                            innerRadius="62%"
                            outerRadius="100%"
                            paddingAngle={2}
                            stroke="none"
                          >
                            {Object.keys(data.by_status).map((k) => (
                              <Cell key={k} fill={STATUS_COLOR[k as OrderStatus]} />
                            ))}
                          </Pie>
                        </PieChart>
                      </ResponsiveContainer>
                    </div>
                    <ul className="flex-1 space-y-1.5 text-sm">
                      {Object.entries(data.by_status).map(([k, v]) => (
                        <li key={k} className="flex items-center justify-between gap-2">
                          <StatusBadge status={k as OrderStatus} />{' '}
                          <span className="tnum font-bold">{v}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 xl:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle>Top produtos</CardTitle>
              </CardHeader>
              <CardContent className="h-60">
                {data.top_products.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted-foreground">Sem vendas no período.</p>
                ) : (
                  <ResponsiveContainer>
                    <BarChart
                      data={data.top_products.map((p) => ({ ...p, revenue: Number(p.revenue) }))}
                      layout="vertical"
                      margin={{ left: 0, right: 12 }}
                    >
                      <XAxis type="number" hide />
                      <YAxis
                        type="category"
                        dataKey="name"
                        width={96}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fontSize: 11, fill: 'var(--foreground)' }}
                        tickFormatter={(v: string) => (v.length > 14 ? v.slice(0, 13) + '…' : v)}
                      />
                      <Tooltip content={<Tip money />} cursor={{ fill: 'var(--muted)' }} />
                      <Bar
                        name="Faturamento"
                        dataKey="revenue"
                        fill="var(--primary-500)"
                        radius={[0, 8, 8, 0]}
                        barSize={16}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PackageX className="size-4 text-warning" /> Estoque abaixo do mínimo
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {data.low_stock_items.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">Tudo em dia. 👌</p>
                ) : (
                  data.low_stock_items.map((p) => (
                    <Link
                      key={p.id}
                      to={`/estoque?q=${encodeURIComponent(p.name)}`}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 hover:bg-muted"
                    >
                      <span className="min-w-0 truncate text-sm font-medium">{p.name}</span>
                      <span className="tnum shrink-0 rounded-full bg-warning-soft px-2 py-0.5 text-xs font-bold text-warning">
                        {formatNumber(p.stock, 3)} / {formatNumber(p.min_stock, 3)} {p.unit}
                      </span>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="size-4 text-destructive" /> Pedidos atrasados
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                {data.late_orders.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">Nenhuma entrega atrasada.</p>
                ) : (
                  data.late_orders.map((o) => (
                    <Link
                      key={o.id}
                      to={`/pedidos/${o.id}`}
                      className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-2 hover:bg-muted"
                    >
                      <span className="min-w-0 truncate text-sm">
                        <b>#{o.number}</b> · {o.customer_name ?? 'Sem cliente'}
                      </span>
                      <span className="flex shrink-0 items-center gap-1 text-xs font-semibold text-destructive">
                        <AlertTriangle className="size-3.5" />{' '}
                        {new Date(o.delivery_date + 'T12:00').toLocaleDateString('pt-BR')}
                      </span>
                    </Link>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {data.orders_count === 0 && data.series.every((s) => s.orders === 0) && (
            <EmptyState
              title="Ainda sem vendas no período"
              description="Crie um pedido e confirme para ver os números ganharem vida."
              action={
                <Link className="font-semibold text-primary underline" to="/pedidos/novo">
                  Criar pedido
                </Link>
              }
            />
          )}
        </div>
      )}
    </>
  )
}
