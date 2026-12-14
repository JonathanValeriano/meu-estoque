import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Download,
  MapPin,
  PackagePlus,
  Pencil,
  Plus,
  Upload,
} from 'lucide-react'
import { useOrg } from '@/features/auth/AuthProvider'
import { useCategories, useMovements, useNoTurnover, useProducts, useProfiles } from '@/lib/queries'
import { isLowStock, MOVEMENT_LABEL } from '@/lib/business'
import { downloadCsv, parseCsv } from '@/lib/csv'
import { formatDateTime, formatMoney, formatNumber, parseDecimal } from '@/lib/format'
import { explainError } from '@/lib/errors'
import { photoUrl, supabase } from '@/lib/supabase'
import type { Product } from '@/lib/types'
import { PageHeader } from '@/components/layout/PageHeader'
import { BottomSearch } from '@/components/layout/BottomSearch'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Select } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { ListSkeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { Chip } from '@/components/shared'
import { cn } from '@/lib/utils'
import { MovementSheet } from './MovementSheet'
import { ProductSheet } from './ProductSheet'

type Tab = 'produtos' | 'movimentos' | 'semgiro'
const CSV_HEAD = [
  'nome',
  'sku',
  'codigo_barras',
  'categoria',
  'unidade',
  'custo',
  'preco',
  'estoque',
  'estoque_minimo',
  'localizacao',
]

export default function Stock() {
  const { orgId, isAdmin } = useOrg()
  const [sp, setSp] = useSearchParams()
  const [tab, setTab] = useState<Tab>('produtos')
  const [q, setQ] = useState(sp.get('q') ?? '')
  const [low, setLow] = useState(sp.get('baixo') === '1')
  const [cat, setCat] = useState('')
  const [showInactive, setShowInactive] = useState(false)
  const [edit, setEdit] = useState<Product | null>(null)
  const [creating, setCreating] = useState(false)
  const [move, setMove] = useState<Product | null>(null)
  const [importOpen, setImportOpen] = useState(false)
  const { data: products, isLoading, error, refetch } = useProducts(orgId)
  const { data: cats = [] } = useCategories(orgId)
  const catName = useMemo(() => Object.fromEntries(cats.map((c) => [c.id, c.name])), [cats])

  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (products ?? []).filter(
      (p) =>
        (showInactive || p.active) &&
        (!low || isLowStock(p)) &&
        (!cat || p.category_id === cat) &&
        (!t || p.name.toLowerCase().includes(t) || p.sku?.toLowerCase().includes(t) || p.barcode === t),
    )
  }, [products, q, low, cat, showInactive])

  const exportCsv = () =>
    downloadCsv(
      'produtos.csv',
      CSV_HEAD,
      (products ?? []).map((p) => [
        p.name,
        p.sku,
        p.barcode,
        p.category_id ? catName[p.category_id] : '',
        p.unit,
        p.cost,
        p.price,
        p.stock,
        p.min_stock,
        p.location,
      ]),
    )

  const actions = (
    <>
      <Button variant="outline" onClick={exportCsv}>
        <Download className="size-4" /> CSV
      </Button>
      {isAdmin && (
        <Button variant="outline" onClick={() => setImportOpen(true)}>
          <Upload className="size-4" /> Importar
        </Button>
      )}
      <Button variant="outline" asChild>
        <Link to="/estoque/entrada">
          <PackagePlus className="size-4" /> Entrada rápida
        </Link>
      </Button>
      {isAdmin && (
        <Button onClick={() => setCreating(true)}>
          <Plus className="size-4" /> Novo produto
        </Button>
      )}
    </>
  )

  return (
    <>
      <PageHeader
        title="Estoque"
        subtitle={products ? `${products.filter((p) => p.active).length} produtos ativos` : undefined}
        actions={actions}
      />
      <div className="mb-3 flex gap-2 overflow-x-auto scrollbar-none" data-no-swipe>
        <Chip active={tab === 'produtos'} onClick={() => setTab('produtos')}>
          Produtos
        </Chip>
        <Chip active={tab === 'movimentos'} onClick={() => setTab('movimentos')}>
          Movimentações
        </Chip>
        <Chip active={tab === 'semgiro'} onClick={() => setTab('semgiro')}>
          Sem giro
        </Chip>
        <span className="mx-1 w-px shrink-0 bg-border" />
        <Chip
          active={low}
          onClick={() => {
            setLow(!low)
            sp.delete('baixo')
            setSp(sp, { replace: true })
          }}
        >
          Estoque baixo
        </Chip>
      </div>
      {/* ações rápidas mobile */}
      <div className="mb-3 grid grid-cols-3 gap-2 lg:hidden">
        <Button asChild variant="outline" size="sm">
          <Link to="/estoque/entrada">
            <PackagePlus className="size-4" /> Entrada
          </Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/estoque/inventario">Inventário</Link>
        </Button>
        {isAdmin ? (
          <Button size="sm" onClick={() => setCreating(true)}>
            <Plus className="size-4" /> Produto
          </Button>
        ) : (
          <Button variant="outline" size="sm" onClick={exportCsv}>
            CSV
          </Button>
        )}
      </div>

      {tab === 'produtos' && (
        <>
          <div className="mb-3 flex gap-2">
            <Select
              aria-label="Categoria"
              value={cat}
              onChange={(e) => setCat(e.target.value)}
              className="max-w-56"
            >
              <option value="">Todas as categorias</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <label className="flex items-center gap-2 text-sm text-muted-foreground">
              <input
                type="checkbox"
                className="size-4"
                checked={showInactive}
                onChange={(e) => setShowInactive(e.target.checked)}
              />{' '}
              Inativos
            </label>
          </div>
          <BottomSearch value={q} onChange={setQ} placeholder="Buscar nome, SKU ou código" className="mb-4" />
          {error ? (
            <ErrorState error={error} onRetry={() => refetch()} />
          ) : isLoading ? (
            <ListSkeleton />
          ) : list.length === 0 ? (
            <EmptyState
              icon={PackagePlus}
              title={products?.length ? 'Nenhum produto encontrado' : 'Nenhum produto cadastrado'}
              description={
                products?.length
                  ? 'Tente outro termo ou remova os filtros.'
                  : 'Cadastre seu primeiro produto (ou importe um CSV) para controlar o estoque.'
              }
              action={
                isAdmin && !products?.length ? (
                  <Button onClick={() => setCreating(true)}>
                    <Plus className="size-4" /> Novo produto
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="hidden overflow-hidden rounded-lg border bg-card shadow-soft lg:block">
                <table className="w-full text-sm">
                  <thead className="bg-muted/60 text-left text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3">Produto</th>
                      <th>SKU</th>
                      <th>Categoria</th>
                      <th className="text-right">Custo</th>
                      <th className="text-right">Preço</th>
                      <th className="text-right">Saldo</th>
                      <th className="px-4 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {list.map((p) => (
                      <tr key={p.id} className={cn(!p.active && 'opacity-55')}>
                        <td className="px-4 py-3">
                          <ProductCell p={p} />
                        </td>
                        <td className="text-muted-foreground">{p.sku ?? '—'}</td>
                        <td className="text-muted-foreground">
                          {p.category_id ? catName[p.category_id] : '—'}
                        </td>
                        <td className="tnum text-right">{formatMoney(p.cost)}</td>
                        <td className="tnum text-right font-semibold">{formatMoney(p.price)}</td>
                        <td className="text-right">
                          <Balance p={p} />
                        </td>
                        <td className="px-4">
                          <div className="flex justify-end gap-1">
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              aria-label={`Movimentar ${p.name}`}
                              onClick={() => setMove(p)}
                            >
                              <ArrowDownToLine className="size-4" />
                            </Button>
                            {isAdmin && (
                              <Button
                                size="icon-sm"
                                variant="ghost"
                                aria-label={`Editar ${p.name}`}
                                onClick={() => setEdit(p)}
                              >
                                <Pencil className="size-4" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="space-y-2.5 pb-28 lg:hidden">
                {list.map((p) => (
                  <li
                    key={p.id}
                    className={cn('rounded-lg border bg-card p-3 shadow-soft', !p.active && 'opacity-55')}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <ProductCell p={p} />
                      <Balance p={p} />
                    </div>
                    <div className="mt-2.5 flex items-center justify-between">
                      <span className="tnum text-sm font-bold">{formatMoney(p.price)}</span>
                      <div className="flex gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => setMove(p)}>
                          <ArrowUpFromLine className="size-4" /> Movimentar
                        </Button>
                        {isAdmin && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            aria-label={`Editar ${p.name}`}
                            onClick={() => setEdit(p)}
                          >
                            <Pencil className="size-4" />
                          </Button>
                        )}
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}
      {tab === 'movimentos' && <Movements orgId={orgId} />}
      {tab === 'semgiro' && <NoTurnover orgId={orgId} />}

      <ProductSheet
        open={creating || !!edit}
        onOpenChange={(o) => {
          if (!o) {
            setCreating(false)
            setEdit(null)
          }
        }}
        product={edit}
      />
      <MovementSheet product={move} onClose={() => setMove(null)} />
      {isAdmin && <ImportSheet open={importOpen} onOpenChange={setImportOpen} />}
    </>
  )
}

function ProductCell({ p }: { p: Product }) {
  const img = photoUrl(p.photo_path)
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-lg bg-muted text-sm font-bold text-muted-foreground">
        {img ? (
          <img src={img} alt="" loading="lazy" className="size-full object-cover" />
        ) : (
          p.name.slice(0, 2).toUpperCase()
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold">
          {p.name}
          {p.variant_label && <span className="font-normal text-muted-foreground"> · {p.variant_label}</span>}
        </span>
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {p.sku ?? 'sem SKU'}
          {p.location && (
            <>
              <MapPin className="size-3" aria-hidden />
              {p.location}
            </>
          )}
          {!p.active && <Badge>Inativo</Badge>}
        </span>
      </span>
    </div>
  )
}

const Balance = ({ p }: { p: Product }) => (
  <span
    className={cn(
      'tnum inline-flex shrink-0 items-center rounded-full px-2.5 py-1 text-xs font-extrabold',
      isLowStock(p) || p.stock < 0 ? 'bg-warning-soft text-warning' : 'bg-muted text-foreground',
    )}
  >
    {formatNumber(p.stock, 3)} {p.unit}
    {isLowStock(p) && ' ▼'}
  </span>
)

function Movements({ orgId }: { orgId: string }) {
  const { data, isLoading, error, refetch } = useMovements(orgId, { limit: 300 })
  const { data: profiles = {} } = useProfiles(orgId)
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />
  if (isLoading) return <ListSkeleton />
  if (!data?.length)
    return (
      <EmptyState
        title="Sem movimentações"
        description="Entradas, saídas e ajustes aparecem aqui, com motivo e responsável."
      />
    )
  const exp = () =>
    downloadCsv(
      'movimentacoes.csv',
      ['data', 'produto', 'sku', 'tipo', 'quantidade', 'saldo_apos', 'motivo', 'usuario'],
      data.map((m) => [
        formatDateTime(m.created_at),
        m.products?.name,
        m.products?.sku,
        MOVEMENT_LABEL[m.type],
        m.quantity,
        m.balance_after,
        m.reason,
        m.user_id ? profiles[m.user_id] : '',
      ]),
    )
  return (
    <>
      <div className="mb-2 flex justify-end">
        <Button size="sm" variant="outline" onClick={exp}>
          <Download className="size-4" /> Exportar CSV
        </Button>
      </div>
      <ul className="divide-y rounded-lg border bg-card pb-0 shadow-soft">
        {data.map((m) => (
          <li key={m.id} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate font-semibold">{m.products?.name}</p>
              <p className="truncate text-xs text-muted-foreground">
                {MOVEMENT_LABEL[m.type]} · {m.reason} · {m.user_id ? (profiles[m.user_id] ?? '—') : '—'} ·{' '}
                {formatDateTime(m.created_at)}
              </p>
            </div>
            <div className="tnum text-right">
              <p className={cn('font-extrabold', m.quantity > 0 ? 'text-success' : 'text-destructive')}>
                {m.quantity > 0 ? '+' : ''}
                {formatNumber(m.quantity, 3)}
              </p>
              <p className="text-xs text-muted-foreground">saldo {formatNumber(m.balance_after ?? 0, 3)}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="h-28 lg:hidden" />
    </>
  )
}

function NoTurnover({ orgId }: { orgId: string }) {
  const { data, isLoading, error, refetch } = useNoTurnover(orgId, 60)
  if (error) return <ErrorState error={error} onRetry={() => refetch()} />
  if (isLoading) return <ListSkeleton rows={4} />
  if (!data?.length)
    return (
      <EmptyState
        title="Nenhum produto parado"
        description="Todo produto com saldo teve saída nos últimos 60 dias."
      />
    )
  return (
    <ul className="divide-y rounded-lg border bg-card shadow-soft">
      {data.map((p) => (
        <li key={p.id} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-semibold">{p.name}</p>
            <p className="text-xs text-muted-foreground">
              {p.last_exit ? `Última saída em ${formatDateTime(p.last_exit)}` : 'Nunca teve saída'}
            </p>
          </div>
          <span className="tnum font-bold">
            {formatNumber(p.stock, 3)} {p.unit}
          </span>
        </li>
      ))}
    </ul>
  )
}

function ImportSheet({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const { orgId } = useOrg()
  const qc = useQueryClient()
  const { data: cats = [] } = useCategories(orgId)
  const { data: products = [] } = useProducts(orgId)
  const input = useRef<HTMLInputElement>(null)
  const [report, setReport] = useState<{ ok: number; updated: number; errors: string[] } | null>(null)

  const run = useMutation({
    mutationFn: async (file: File) => {
      const rows = parseCsv(await file.text())
      if (rows.length < 2) throw new Error('Arquivo vazio.')
      const head = rows[0].map((h) => h.trim().toLowerCase())
      const col = (r: string[], k: string) => (r[head.indexOf(k)] ?? '').trim()
      if (head.indexOf('nome') < 0) throw new Error('Coluna obrigatória ausente: nome')
      const catByName = new Map(cats.map((c) => [c.name.toLowerCase(), c.id]))
      const bySku = new Map(products.filter((p) => p.sku).map((p) => [p.sku!.toLowerCase(), p]))
      const errors: string[] = []
      let ok = 0,
        updated = 0
      for (let i = 1; i < rows.length; i++) {
        const r = rows[i]
        const name = col(r, 'nome')
        if (!name) {
          errors.push(`Linha ${i + 1}: nome vazio`)
          continue
        }
        const cost = col(r, 'custo') ? parseDecimal(col(r, 'custo')) : 0,
          price = col(r, 'preco') ? parseDecimal(col(r, 'preco')) : 0
        const stock = col(r, 'estoque') ? parseDecimal(col(r, 'estoque')) : 0,
          min = col(r, 'estoque_minimo') ? parseDecimal(col(r, 'estoque_minimo')) : 0
        if ([cost, price, stock, min].some((n) => Number.isNaN(n) || n < 0)) {
          errors.push(`Linha ${i + 1} (${name}): número inválido`)
          continue
        }
        let category_id: string | null = null
        const cn = col(r, 'categoria')
        if (cn) {
          category_id = catByName.get(cn.toLowerCase()) ?? null
          if (!category_id) {
            const c = await supabase
              .from('categories')
              .insert({ org_id: orgId, name: cn })
              .select('id')
              .single()
            if (!c.error) {
              category_id = c.data.id
              catByName.set(cn.toLowerCase(), c.data.id)
            }
          }
        }
        const row = {
          name,
          sku: col(r, 'sku') || null,
          barcode: col(r, 'codigo_barras') || null,
          category_id,
          unit: col(r, 'unidade') || 'un',
          cost,
          price,
          min_stock: min,
          location: col(r, 'localizacao') || null,
        }
        const existing = row.sku ? bySku.get(row.sku.toLowerCase()) : undefined
        if (existing) {
          const { error } = await supabase
            .from('products')
            .update(row)
            .eq('id', existing.id)
            .eq('org_id', orgId)
          if (error) errors.push(`Linha ${i + 1} (${name}): ${explainError(error)}`)
          else updated++
        } else {
          const { data, error } = await supabase
            .from('products')
            .insert({ ...row, org_id: orgId })
            .select('id')
            .single()
          if (error) {
            errors.push(`Linha ${i + 1} (${name}): ${explainError(error)}`)
            continue
          }
          ok++
          if (stock > 0)
            await supabase.rpc('record_movement', {
              p_product: data.id,
              p_type: 'entry',
              p_qty: stock,
              p_reason: 'Importação CSV',
            })
        }
      }
      return { ok, updated, errors }
    },
    onSuccess: (r) => {
      setReport(r)
      for (const k of ['products', 'categories', 'movements'])
        void qc.invalidateQueries({ queryKey: [k, orgId] })
    },
    onError: (e) => toast.error(explainError(e)),
  })
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o)
        if (!o) setReport(null)
      }}
      title="Importar produtos (CSV)"
      description="Produtos com SKU já existente são atualizados; os demais são criados. O estoque do arquivo vira uma entrada."
    >
      <div className="space-y-4 pt-1">
        <Button
          variant="outline"
          className="w-full"
          onClick={() =>
            downloadCsv('modelo-produtos.csv', CSV_HEAD, [
              [
                'Café torrado 500g',
                'CAF-500',
                '7890000000017',
                'Mercearia',
                'un',
                '18,90',
                '29,90',
                '12',
                '5',
                'Corredor 1',
              ],
            ])
          }
        >
          <Download className="size-4" /> Baixar modelo
        </Button>
        <input
          ref={input}
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          aria-label="Arquivo CSV"
          onChange={(e) => {
            const f = e.target.files?.[0]
            if (f) run.mutate(f)
            e.target.value = ''
          }}
        />
        <Button className="w-full" size="lg" loading={run.isPending} onClick={() => input.current?.click()}>
          <Upload className="size-4" /> Escolher arquivo
        </Button>
        {report && (
          <div role="status" className="space-y-2 rounded-lg bg-muted p-3 text-sm">
            <p>
              <b>{report.ok}</b> criados · <b>{report.updated}</b> atualizados ·{' '}
              <b className={report.errors.length ? 'text-destructive' : ''}>{report.errors.length}</b> com
              erro
            </p>
            {report.errors.length > 0 && (
              <ul className="max-h-40 list-disc space-y-0.5 overflow-y-auto pl-4 text-xs text-destructive">
                {report.errors.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </Sheet>
  )
}
