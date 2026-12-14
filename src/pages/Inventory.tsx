import { useMemo, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ClipboardCheck, ScanLine } from 'lucide-react'
import { useOrg } from '@/features/auth/AuthProvider'
import { useProducts } from '@/lib/queries'
import { explainError } from '@/lib/errors'
import { formatNumber } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/layout/PageHeader'
import { BottomSearch } from '@/components/layout/BottomSearch'
import { Scanner } from '@/components/Scanner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ListSkeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { cn } from '@/lib/utils'

/** Inventário/contagem: informe o que contou; cada diferença vira uma movimentação de ajuste (com motivo e usuário). */
export default function Inventory() {
  const { orgId } = useOrg()
  const qc = useQueryClient()
  const { data, isLoading, error, refetch } = useProducts(orgId)
  const [q, setQ] = useState('')
  const [counts, setCounts] = useState<Record<string, string>>({})
  const [scan, setScan] = useState(false)
  const list = useMemo(
    () =>
      (data ?? []).filter(
        (p) =>
          p.active &&
          (!q.trim() ||
            p.name.toLowerCase().includes(q.toLowerCase()) ||
            p.sku?.toLowerCase().includes(q.toLowerCase()) ||
            p.barcode === q.trim()),
      ),
    [data, q],
  )
  const changed = useMemo(
    () =>
      (data ?? []).filter(
        (p) => counts[p.id] !== undefined && counts[p.id] !== '' && Number(counts[p.id]) !== Number(p.stock),
      ),
    [data, counts],
  )

  const apply = useMutation({
    mutationFn: async () => {
      for (const p of changed) {
        const { error } = await supabase.rpc('count_stock', {
          p_product: p.id,
          p_counted: Number(counts[p.id]),
          p_reason: 'Contagem de inventário',
        })
        if (error) throw new Error(`${p.name}: ${explainError(error)}`)
      }
    },
    onSuccess: () => {
      for (const k of ['products', 'movements', 'dashboard'])
        void qc.invalidateQueries({ queryKey: [k, orgId] })
      toast.success(`${changed.length} ajuste(s) lançado(s)`)
      setCounts({})
    },
    onError: (e) => {
      toast.error(explainError(e))
      void qc.invalidateQueries({ queryKey: ['products', orgId] })
    },
  })

  return (
    <>
      <PageHeader
        title="Inventário"
        subtitle="Conte e ajuste o saldo"
        back
        actions={
          <Button variant="outline" onClick={() => setScan((s) => !s)}>
            <ScanLine className="size-4" /> Escanear
          </Button>
        }
      />
      <div className="mb-3 lg:hidden">
        <Button variant="outline" className="w-full" onClick={() => setScan((s) => !s)}>
          <ScanLine className="size-4" /> {scan ? 'Fechar câmera' : 'Escanear produto'}
        </Button>
      </div>
      {scan && (
        <div className="mx-auto mb-4 max-w-md">
          <Scanner
            onClose={() => setScan(false)}
            onDetect={(c) => {
              setQ(c)
              setScan(false)
            }}
          />
        </div>
      )}
      <BottomSearch value={q} onChange={setQ} placeholder="Buscar produto" className="mb-4" />
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <ListSkeleton />
      ) : list.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Nenhum produto"
          description="Cadastre produtos para fazer a contagem."
        />
      ) : (
        <ul className="space-y-2 pb-44">
          {list.map((p) => {
            const v = counts[p.id]
            const diff = v !== undefined && v !== '' ? Number(v) - Number(p.stock) : 0
            return (
              <li
                key={p.id}
                className={cn(
                  'flex items-center gap-3 rounded-lg border bg-card p-3',
                  diff !== 0 && 'border-accent ring-1 ring-accent',
                )}
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Sistema:{' '}
                    <b className="tnum">
                      {formatNumber(p.stock, 3)} {p.unit}
                    </b>
                    {diff !== 0 && (
                      <b className={cn('tnum ml-2', diff > 0 ? 'text-success' : 'text-destructive')}>
                        {diff > 0 ? '+' : ''}
                        {formatNumber(diff, 3)}
                      </b>
                    )}
                  </p>
                </div>
                <Input
                  aria-label={`Contagem de ${p.name}`}
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  placeholder="Contado"
                  value={v ?? ''}
                  onChange={(e) => setCounts((c) => ({ ...c, [p.id]: e.target.value }))}
                  className="tnum h-12 w-28 text-center text-lg font-bold"
                />
              </li>
            )
          })}
        </ul>
      )}
      {changed.length > 0 && (
        <div className="glass fixed inset-x-0 bottom-[calc(5.5rem+var(--safe-bottom))] z-40 mx-4 flex items-center justify-between gap-3 rounded-2xl border p-3 shadow-float lg:bottom-6 lg:left-auto lg:right-8 lg:mx-0 lg:w-96">
          <p className="text-sm font-semibold">{changed.length} diferença(s)</p>
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" onClick={() => setCounts({})}>
              Limpar
            </Button>
            <Button variant="accent" loading={apply.isPending} onClick={() => apply.mutate()}>
              Aplicar ajustes
            </Button>
          </div>
        </div>
      )}
    </>
  )
}
