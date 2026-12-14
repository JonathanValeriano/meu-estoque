import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { ImagePlus, ScanLine } from 'lucide-react'
import { useOrg } from '@/features/auth/AuthProvider'
import { useCategories, useProducts, useUnits } from '@/lib/queries'
import { explainError } from '@/lib/errors'
import { PHOTO_BUCKET, photoUrl, supabase } from '@/lib/supabase'
import type { Product } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Scanner } from '@/components/Scanner'

const n = (msg = 'Número inválido') => z.number({ error: msg }).min(0, 'Não pode ser negativo')
const schema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(160),
  sku: z.string().trim().max(60),
  barcode: z.string().trim().max(64),
  category_id: z.string(),
  unit: z.string().min(1),
  cost: n(),
  price: n(),
  min_stock: n(),
  initial_stock: n(),
  location: z.string().trim().max(80),
  active: z.boolean(),
  parent_id: z.string(),
  variant_label: z.string().trim().max(60),
})
type V = z.infer<typeof schema>

/** Reduz a foto no navegador (máx. 1024px, JPEG) antes do upload — economiza dados no celular. */
async function shrink(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file)
  const s = Math.min(1, 1024 / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s)
  c.height = Math.round(bmp.height * s)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  return new Promise((res, rej) =>
    c.toBlob((b) => (b ? res(b) : rej(new Error('Imagem inválida'))), 'image/jpeg', 0.82),
  )
}

export function ProductSheet({
  open,
  onOpenChange,
  product,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  product?: Product | null
}) {
  const { orgId, org } = useOrg()
  const qc = useQueryClient()
  const { data: cats = [] } = useCategories(orgId)
  const { data: units = [] } = useUnits(orgId)
  const { data: products = [] } = useProducts(orgId)
  const [photo, setPhoto] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const [scan, setScan] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<V>({ resolver: zodResolver(schema) })

  useEffect(() => {
    if (!open) return
    setFile(null)
    setScan(false)
    setPhoto(photoUrl(product?.photo_path))
    reset({
      name: product?.name ?? '',
      sku: product?.sku ?? '',
      barcode: product?.barcode ?? '',
      category_id: product?.category_id ?? '',
      unit: product?.unit ?? 'un',
      cost: Number(product?.cost ?? 0),
      price: Number(product?.price ?? 0),
      min_stock: Number(product?.min_stock ?? org.default_min_stock ?? 0),
      initial_stock: 0,
      location: product?.location ?? '',
      active: product?.active ?? true,
      parent_id: product?.parent_id ?? '',
      variant_label: product?.variant_label ?? '',
    })
  }, [open, product, reset, org.default_min_stock])

  const save = useMutation({
    mutationFn: async (v: V) => {
      let photo_path = product?.photo_path ?? null
      if (file) {
        const blob = await shrink(file)
        const path = `${orgId}/${crypto.randomUUID()}.jpg`
        const up = await supabase.storage
          .from(PHOTO_BUCKET)
          .upload(path, blob, { contentType: 'image/jpeg', upsert: false })
        if (up.error) throw up.error
        photo_path = path
      }
      const row = {
        name: v.name,
        sku: v.sku || null,
        barcode: v.barcode || null,
        category_id: v.category_id || null,
        unit: v.unit,
        cost: v.cost,
        price: v.price,
        min_stock: v.min_stock,
        location: v.location || null,
        active: v.active,
        parent_id: v.parent_id || null,
        variant_label: v.variant_label || null,
        photo_path,
      }
      if (product) {
        const { error } = await supabase.from('products').update(row).eq('id', product.id).eq('org_id', orgId)
        if (error) throw error
      } else {
        const { data, error } = await supabase
          .from('products')
          .insert({ ...row, org_id: orgId })
          .select('id')
          .single()
        if (error) throw error
        if (v.initial_stock > 0) {
          const r = await supabase.rpc('record_movement', {
            p_product: data.id,
            p_type: 'entry',
            p_qty: v.initial_stock,
            p_reason: 'Saldo inicial',
          })
          if (r.error) throw r.error
        }
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['products', orgId] })
      void qc.invalidateQueries({ queryKey: ['movements', orgId] })
      toast.success('Produto salvo')
      onOpenChange(false)
    },
    onError: (e) => toast.error(explainError(e)),
  })

  const active = watch('active')
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={product ? 'Editar produto' : 'Novo produto'}
      footer={
        <Button form="product-form" type="submit" size="lg" className="w-full" loading={save.isPending}>
          Salvar produto
        </Button>
      }
    >
      <form
        id="product-form"
        onSubmit={handleSubmit((v) => save.mutate(v))}
        className="space-y-4 pt-1"
        noValidate
      >
        <div className="flex items-center gap-4">
          <label className="grid size-20 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-xl border-2 border-dashed text-muted-foreground hover:bg-muted">
            {photo ? (
              <img src={photo} alt="Foto do produto" className="size-full object-cover" />
            ) : (
              <ImagePlus className="size-6" aria-hidden />
            )}
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              aria-label="Foto do produto"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) {
                  setFile(f)
                  setPhoto(URL.createObjectURL(f))
                }
              }}
            />
          </label>
          <div className="min-w-0 flex-1">
            <Field label="Nome" htmlFor="p-name" error={errors.name?.message}>
              <Input id="p-name" autoComplete="off" {...register('name')} />
            </Field>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU" htmlFor="p-sku">
            <Input id="p-sku" autoCapitalize="characters" {...register('sku')} />
          </Field>
          <Field label="Código de barras" htmlFor="p-bar">
            <div className="flex gap-1.5">
              <Input id="p-bar" inputMode="numeric" {...register('barcode')} />
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-label="Escanear código"
                onClick={() => setScan((s) => !s)}
              >
                <ScanLine className="size-5" />
              </Button>
            </div>
          </Field>
        </div>
        {scan && (
          <Scanner
            onDetect={(c) => {
              setValue('barcode', c, { shouldDirty: true })
              setScan(false)
            }}
            onClose={() => setScan(false)}
          />
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoria" htmlFor="p-cat">
            <Select id="p-cat" {...register('category_id')}>
              <option value="">Sem categoria</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Unidade" htmlFor="p-un">
            <Select id="p-un" {...register('unit')}>
              {(units.length ? units.map((u) => u.code) : ['un']).map((u) => (
                <option key={u}>{u}</option>
              ))}
            </Select>
          </Field>
          <Field label="Custo (R$)" htmlFor="p-cost" error={errors.cost?.message}>
            <Input
              id="p-cost"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              {...register('cost', { valueAsNumber: true })}
            />
          </Field>
          <Field label="Preço de venda (R$)" htmlFor="p-price" error={errors.price?.message}>
            <Input
              id="p-price"
              type="number"
              step="0.01"
              min="0"
              inputMode="decimal"
              {...register('price', { valueAsNumber: true })}
            />
          </Field>
          {!product && (
            <Field
              label="Estoque inicial"
              htmlFor="p-init"
              hint="Gera uma entrada “Saldo inicial”"
              error={errors.initial_stock?.message}
            >
              <Input
                id="p-init"
                type="number"
                step="any"
                min="0"
                inputMode="decimal"
                {...register('initial_stock', { valueAsNumber: true })}
              />
            </Field>
          )}
          <Field label="Estoque mínimo" htmlFor="p-min" error={errors.min_stock?.message}>
            <Input
              id="p-min"
              type="number"
              step="any"
              min="0"
              inputMode="decimal"
              {...register('min_stock', { valueAsNumber: true })}
            />
          </Field>
        </div>
        {product && (
          <p className="rounded-md bg-muted px-3 py-2 text-xs text-muted-foreground">
            Saldo atual:{' '}
            <b>
              {product.stock} {product.unit}
            </b>
            . O saldo só muda por movimentações (entrada, saída, ajuste…).
          </p>
        )}
        <Field label="Localização" htmlFor="p-loc">
          <Input id="p-loc" placeholder="Ex.: Corredor 3, prateleira B" {...register('location')} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Variação de (opcional)" htmlFor="p-par">
            <Select id="p-par" {...register('parent_id')}>
              <option value="">—</option>
              {products
                .filter((p) => !p.parent_id && p.id !== product?.id)
                .map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
            </Select>
          </Field>
          <Field label="Rótulo da variação" htmlFor="p-var">
            <Input id="p-var" placeholder="Ex.: 500g, Azul" {...register('variant_label')} />
          </Field>
        </div>
        <div className="flex items-center justify-between rounded-lg border p-3">
          <label htmlFor="p-active" className="text-sm font-semibold">
            Produto ativo
            <span className="block text-xs font-normal text-muted-foreground">
              Inativos não aparecem na busca de pedidos
            </span>
          </label>
          <Switch id="p-active" checked={active} onCheckedChange={(c) => setValue('active', c)} />
        </div>
      </form>
    </Sheet>
  )
}
