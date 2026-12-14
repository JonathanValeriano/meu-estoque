import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Controller, useFieldArray, useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Trash2, UserPlus } from 'lucide-react'
import { useOrg } from '@/features/auth/AuthProvider'
import { useCustomers, useOrder, useProducts } from '@/lib/queries'
import { CHANNELS, enforceRolePricing, findShortages, orderTotals, PAYMENTS } from '@/lib/business'
import { formatMoney } from '@/lib/format'
import { explainError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { PageHeader } from '@/components/layout/PageHeader'
import { ProductPicker } from '@/components/ProductPicker'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Field, Input, Select, Textarea } from '@/components/ui/input'
import { ListSkeleton } from '@/components/ui/skeleton'
import { ErrorState } from '@/components/ui/states'
import { CustomerSheet } from './Customers'

const num = z.number({ error: 'Número inválido' })
const schema = z.object({
  customer_id: z.string(),
  channel: z.string(),
  payment_method: z.string(),
  delivery_date: z.string(),
  shipping: num.min(0, 'Não pode ser negativo'),
  notes: z.string().max(1000),
  items: z
    .array(
      z.object({
        product_id: z.string(),
        name: z.string(),
        quantity: num.gt(0, 'Maior que zero'),
        unit_price: num.min(0),
        discount_pct: num.min(0).max(100, 'Máx. 100%'),
      }),
    )
    .min(1, 'Adicione ao menos um item'),
})
type Values = z.infer<typeof schema>

export default function OrderForm() {
  const { id } = useParams()
  const [sp] = useSearchParams()
  const { orgId, role, org } = useOrg()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data: products = [] } = useProducts(orgId)
  const { data: customers = [] } = useCustomers(orgId)
  const existing = useOrder(orgId, id)
  const [newCustomer, setNewCustomer] = useState(false)
  const locked = !!existing.data && existing.data.order.status !== 'draft'
  const operator = role === 'operator'

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      customer_id: sp.get('cliente') ?? '',
      channel: CHANNELS[0],
      payment_method: PAYMENTS[0],
      delivery_date: '',
      shipping: 0,
      notes: '',
      items: [],
    },
  })
  const { fields, append, remove } = useFieldArray({ control, name: 'items' })

  useEffect(() => {
    if (!existing.data) return
    const { order, items } = existing.data
    reset({
      customer_id: order.customer_id ?? '',
      channel: order.channel ?? '',
      payment_method: order.payment_method ?? '',
      delivery_date: order.delivery_date ?? '',
      shipping: Number(order.shipping),
      notes: order.notes ?? '',
      items: items.map((i) => ({
        product_id: i.product_id,
        name: i.product_name,
        quantity: Number(i.quantity),
        unit_price: Number(i.unit_price),
        discount_pct: Number(i.discount_pct),
      })),
    })
  }, [existing.data, reset])

  const items = watch('items')
  const shipping = watch('shipping')
  const totals = useMemo(
    () =>
      orderTotals(
        items.map((i) => ({
          quantity: Number(i.quantity) || 0,
          unit_price: Number(i.unit_price) || 0,
          discount_pct: Number(i.discount_pct) || 0,
        })),
        Number(shipping) || 0,
      ),
    [items, shipping],
  )

  const save = useMutation({
    mutationFn: async ({ v, confirm }: { v: Values; confirm: boolean }) => {
      const payload = {
        id: id ?? null,
        org_id: orgId,
        customer_id: v.customer_id || null,
        channel: v.channel,
        payment_method: v.payment_method,
        delivery_date: v.delivery_date || null,
        shipping: v.shipping,
        notes: v.notes,
      }
      const { data, error } = await supabase.rpc('save_order', {
        p_order: payload,
        p_items: locked
          ? []
          : v.items.map((i) => ({
              product_id: i.product_id,
              quantity: i.quantity,
              unit_price: i.unit_price,
              discount_pct: i.discount_pct,
            })),
      })
      if (error) throw error
      const oid = data as string
      if (confirm) {
        const stock = Object.fromEntries(products.map((p) => [p.id, Number(p.stock)]))
        const short = findShortages(
          v.items.map((i) => ({ product_id: i.product_id, name: i.name, quantity: i.quantity })),
          stock,
          org.allow_negative_stock,
        )
        if (short.length)
          throw new Error(
            `Estoque insuficiente para: ${short.map((s) => `${s.name} (saldo ${s.available}, pedido ${s.required})`).join('; ')}. Pedido salvo como rascunho.`,
          )
        const r = await supabase.rpc('change_order_status', { p_order: oid, p_to: 'confirmed' })
        if (r.error) throw r.error
      }
      return oid
    },
    onSuccess: (oid, { confirm }) => {
      void qc.invalidateQueries()
      toast.success(confirm ? 'Pedido confirmado e estoque baixado' : 'Pedido salvo')
      nav(`/pedidos/${oid}`, { replace: true })
    },
    onError: (e) => toast.error(explainError(e)),
  })

  if (id && existing.isLoading)
    return (
      <>
        <PageHeader title="Pedido" back />
        <ListSkeleton rows={3} />
      </>
    )
  if (id && existing.error)
    return (
      <>
        <PageHeader title="Pedido" back />
        <ErrorState error={existing.error} onRetry={() => existing.refetch()} />
      </>
    )

  const addProduct = (p: (typeof products)[number]) => {
    const dup = items.findIndex((i) => i.product_id === p.id)
    if (dup >= 0) return setValue(`items.${dup}.quantity`, Number(items[dup].quantity) + 1)
    append(
      enforceRolePricing(
        role,
        { product_id: p.id, name: p.name, quantity: 1, unit_price: Number(p.price), discount_pct: 0 },
        Number(p.price),
      ),
    )
  }
  const submit = (confirm: boolean) => handleSubmit((v) => save.mutate({ v, confirm }))

  return (
    <>
      <PageHeader title={id ? `Editar pedido #${existing.data?.order.number ?? ''}` : 'Novo pedido'} back />
      <form onSubmit={submit(false)} className="grid gap-4 pb-32 lg:grid-cols-[1fr_340px] lg:pb-8">
        <div className="space-y-4">
          <Card>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Cliente" htmlFor="customer">
                  <div className="flex gap-2">
                    <Select id="customer" {...register('customer_id')}>
                      <option value="">Sem cliente (balcão)</option>
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </Select>
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      aria-label="Novo cliente"
                      onClick={() => setNewCustomer(true)}
                    >
                      <UserPlus className="size-5" />
                    </Button>
                  </div>
                </Field>
              </div>
              <Field label="Canal de venda" htmlFor="channel">
                <Select id="channel" {...register('channel')}>
                  {CHANNELS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Forma de pagamento" htmlFor="pay">
                <Select id="pay" {...register('payment_method')}>
                  {PAYMENTS.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Data de entrega" htmlFor="date">
                <Input id="date" type="date" {...register('delivery_date')} />
              </Field>
              <Field label="Frete (R$)" htmlFor="ship" error={errors.shipping?.message}>
                <Input
                  id="ship"
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  disabled={locked}
                  {...register('shipping', { valueAsNumber: true })}
                />
              </Field>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3">
              <h2 className="font-bold">Itens</h2>
              {!locked && <ProductPicker products={products} onPick={addProduct} />}
              {locked && (
                <p className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
                  Os itens não podem ser alterados depois da confirmação. Cancele e crie outro pedido se
                  precisar.
                </p>
              )}
              {errors.items?.message && (
                <p role="alert" className="text-sm font-medium text-destructive">
                  {errors.items.message}
                </p>
              )}
              <ul className="space-y-2.5">
                {fields.map((f, i) => {
                  const it = items[i]
                  const line = orderTotals([
                    {
                      quantity: Number(it?.quantity) || 0,
                      unit_price: Number(it?.unit_price) || 0,
                      discount_pct: Number(it?.discount_pct) || 0,
                    },
                  ]).total
                  const p = products.find((x) => x.id === f.product_id)
                  return (
                    <li key={f.id} className="rounded-lg border p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{f.name}</p>
                          {p && (
                            <p className="text-xs text-muted-foreground">
                              saldo {p.stock} {p.unit}
                            </p>
                          )}
                        </div>
                        {!locked && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`Remover ${f.name}`}
                            onClick={() => remove(i)}
                          >
                            <Trash2 className="size-4 text-destructive" />
                          </Button>
                        )}
                      </div>
                      <div className="mt-2 grid grid-cols-3 gap-2">
                        <Field label="Qtd" htmlFor={`q${i}`} error={errors.items?.[i]?.quantity?.message}>
                          <Input
                            id={`q${i}`}
                            type="number"
                            step="any"
                            min="0"
                            inputMode="decimal"
                            disabled={locked}
                            {...register(`items.${i}.quantity`, { valueAsNumber: true })}
                          />
                        </Field>
                        <Field label="Preço" htmlFor={`p${i}`}>
                          <Input
                            id={`p${i}`}
                            type="number"
                            step="0.01"
                            min="0"
                            inputMode="decimal"
                            disabled={locked || operator}
                            title={operator ? 'Operador usa o preço do catálogo' : undefined}
                            {...register(`items.${i}.unit_price`, { valueAsNumber: true })}
                          />
                        </Field>
                        <Field
                          label="Desc. %"
                          htmlFor={`d${i}`}
                          error={errors.items?.[i]?.discount_pct?.message}
                        >
                          <Input
                            id={`d${i}`}
                            type="number"
                            step="0.01"
                            min="0"
                            max="100"
                            inputMode="decimal"
                            disabled={locked || operator}
                            {...register(`items.${i}.discount_pct`, { valueAsNumber: true })}
                          />
                        </Field>
                      </div>
                      <p className="tnum mt-2 text-right text-sm font-bold">{formatMoney(line)}</p>
                    </li>
                  )
                })}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardContent>
              <Field label="Observações" htmlFor="notes">
                <Textarea id="notes" maxLength={1000} {...register('notes')} />
              </Field>
            </CardContent>
          </Card>
        </div>

        <aside className="lg:sticky lg:top-24 lg:self-start">
          <Card className="hidden lg:block">
            <CardContent className="space-y-2 text-sm">
              <Totals t={totals} />
              <div className="grid gap-2 pt-3">
                <Button type="submit" variant="outline" loading={save.isPending}>
                  Salvar {locked ? 'alterações' : 'rascunho'}
                </Button>
                {!locked && (
                  <Button type="button" onClick={submit(true)} loading={save.isPending}>
                    Salvar e confirmar
                  </Button>
                )}
                <Button asChild variant="ghost">
                  <Link to={id ? `/pedidos/${id}` : '/pedidos'}>Cancelar</Link>
                </Button>
              </div>
            </CardContent>
          </Card>
        </aside>

        {/* barra de ações mobile */}
        <div className="glass fixed inset-x-0 bottom-0 z-40 border-t p-3 pb-[calc(0.75rem+var(--safe-bottom))] lg:hidden">
          <div className="mx-auto flex max-w-md items-center gap-3">
            <div className="tnum min-w-0 flex-1">
              <p className="text-xs text-muted-foreground">Total</p>
              <p className="text-xl font-extrabold">{formatMoney(totals.total)}</p>
            </div>
            <Button type="submit" variant="outline" loading={save.isPending}>
              Salvar
            </Button>
            {!locked && (
              <Button type="button" onClick={submit(true)} loading={save.isPending}>
                Confirmar
              </Button>
            )}
          </div>
        </div>
      </form>
      <Controller
        control={control}
        name="customer_id"
        render={({ field }) => (
          <CustomerSheet
            open={newCustomer}
            onOpenChange={setNewCustomer}
            onSaved={(c) => field.onChange(c.id)}
          />
        )}
      />
    </>
  )
}

export function Totals({ t }: { t: ReturnType<typeof orderTotals> }) {
  return (
    <dl className="tnum space-y-1.5">
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Subtotal</dt>
        <dd>{formatMoney(t.subtotal)}</dd>
      </div>
      {t.discount > 0 && (
        <div className="flex justify-between">
          <dt className="text-muted-foreground">Descontos</dt>
          <dd>−{formatMoney(t.discount)}</dd>
        </div>
      )}
      <div className="flex justify-between">
        <dt className="text-muted-foreground">Frete</dt>
        <dd>{formatMoney(t.shipping)}</dd>
      </div>
      <div className="flex justify-between border-t pt-2 text-lg font-extrabold">
        <dt>Total</dt>
        <dd>{formatMoney(t.total)}</dd>
      </div>
    </dl>
  )
}
