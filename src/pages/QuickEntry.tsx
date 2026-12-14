import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Minus, Plus, ScanLine } from 'lucide-react'
import { useOrg } from '@/features/auth/AuthProvider'
import { useProducts } from '@/lib/queries'
import { MOVEMENT_LABEL } from '@/lib/business'
import { explainError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { MovementType, Product } from '@/lib/types'
import { PageHeader } from '@/components/layout/PageHeader'
import { ProductPicker } from '@/components/ProductPicker'
import { Scanner } from '@/components/Scanner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Chip } from '@/components/shared'

const TYPES: MovementType[] = ['entry', 'return', 'exit', 'loss']

/** Entrada rápida pensada para o celular: escaneia/busca, ajusta a quantidade com + / − e lança. */
export default function QuickEntry() {
  const { orgId } = useOrg()
  const qc = useQueryClient()
  const [sp] = useSearchParams()
  const { data: products = [] } = useProducts(orgId)
  const [scan, setScan] = useState(sp.get('scan') === '1')
  const [product, setProduct] = useState<Product | null>(null)
  const [qty, setQty] = useState(1)
  const [type, setType] = useState<MovementType>('entry')
  const [reason, setReason] = useState('')
  const [count, setCount] = useState(0)

  const onCode = (code: string) => {
    const p = products.find((x) => x.barcode === code || x.sku === code)
    if (p) {
      setProduct(p)
      setScan(false)
      setQty(1)
    } else toast.error(`Código ${code} não cadastrado.`)
  }
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc('record_movement', {
        p_product: product!.id,
        p_type: type,
        p_qty: qty,
        p_reason: reason.trim() || (type === 'entry' ? 'Entrada rápida' : MOVEMENT_LABEL[type]),
      })
      if (error) throw error
    },
    onSuccess: () => {
      for (const k of ['products', 'movements', 'dashboard'])
        void qc.invalidateQueries({ queryKey: [k, orgId] })
      toast.success(`${MOVEMENT_LABEL[type]} de ${qty} × ${product!.name}`)
      setCount((c) => c + 1)
      setProduct(null)
      setQty(1)
      setReason('')
    },
    onError: (e) => toast.error(explainError(e)),
  })

  return (
    <>
      <PageHeader
        title="Entrada rápida"
        subtitle={count ? `${count} lançamento(s) nesta sessão` : 'Escaneie ou busque o produto'}
        back
      />
      <div className="mx-auto max-w-lg space-y-4 pb-32">
        <div className="flex gap-2 overflow-x-auto scrollbar-none" data-no-swipe>
          {TYPES.map((t) => (
            <Chip key={t} active={type === t} onClick={() => setType(t)}>
              {MOVEMENT_LABEL[t]}
            </Chip>
          ))}
        </div>
        {scan ? (
          <Scanner onDetect={onCode} onClose={() => setScan(false)} />
        ) : (
          <div className="flex gap-2">
            <div className="flex-1">
              <ProductPicker
                products={products}
                onPick={(p) => {
                  setProduct(p)
                  setQty(1)
                }}
                autoFocus
              />
            </div>
            <Button variant="outline" size="icon" aria-label="Escanear" onClick={() => setScan(true)}>
              <ScanLine className="size-5" />
            </Button>
          </div>
        )}
        {product && (
          <Card>
            <CardContent className="space-y-4">
              <div>
                <p className="text-lg font-bold">{product.name}</p>
                <p className="text-sm text-muted-foreground">
                  Saldo atual:{' '}
                  <b className="tnum text-foreground">
                    {product.stock} {product.unit}
                  </b>
                </p>
              </div>
              <div className="flex items-center justify-center gap-3">
                <Button
                  variant="outline"
                  size="icon"
                  className="size-14"
                  aria-label="Diminuir"
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                >
                  <Minus className="size-6" />
                </Button>
                <Input
                  aria-label="Quantidade"
                  type="number"
                  step="any"
                  min="0"
                  inputMode="decimal"
                  value={qty}
                  onChange={(e) => setQty(Number(e.target.value))}
                  className="tnum h-14 w-28 text-center text-2xl font-extrabold"
                />
                <Button
                  variant="outline"
                  size="icon"
                  className="size-14"
                  aria-label="Aumentar"
                  onClick={() => setQty((q) => q + 1)}
                >
                  <Plus className="size-6" />
                </Button>
              </div>
              <Input
                aria-label="Motivo"
                placeholder="Motivo (opcional na entrada)"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
              <Button
                size="lg"
                className="w-full"
                disabled={!(qty > 0)}
                loading={save.isPending}
                onClick={() => save.mutate()}
              >
                Lançar {MOVEMENT_LABEL[type].toLowerCase()}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </>
  )
}
