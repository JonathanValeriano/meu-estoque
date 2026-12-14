import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { Mail, Phone, Plus, Trash2, Users } from 'lucide-react'
import { useOrg } from '@/features/auth/AuthProvider'
import { useCustomers, useCustomerStats, useOrders } from '@/lib/queries'
import { formatDate, formatMoney } from '@/lib/format'
import { explainError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { Customer } from '@/lib/types'
import { PageHeader } from '@/components/layout/PageHeader'
import { BottomSearch } from '@/components/layout/BottomSearch'
import { Button } from '@/components/ui/button'
import { Field, Input, Textarea } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'
import { ListSkeleton } from '@/components/ui/skeleton'
import { EmptyState, ErrorState } from '@/components/ui/states'
import { ConfirmDialog, StatusBadge } from '@/components/shared'

const schema = z.object({
  name: z.string().trim().min(1, 'Informe o nome').max(120),
  phone: z.string().trim().max(30),
  email: z
    .string()
    .trim()
    .max(160)
    .refine((v) => !v || /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v), 'E-mail inválido'),
  address: z.string().trim().max(300),
  notes: z.string().trim().max(1000),
})
type V = z.infer<typeof schema>

export function CustomerSheet({
  open,
  onOpenChange,
  customer,
  onSaved,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  customer?: Customer | null
  onSaved?: (c: Customer) => void
}) {
  const { orgId } = useOrg()
  const qc = useQueryClient()
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<V>({
    resolver: zodResolver(schema),
    defaultValues: { name: '', phone: '', email: '', address: '', notes: '' },
  })
  useEffect(() => {
    if (open)
      reset({
        name: customer?.name ?? '',
        phone: customer?.phone ?? '',
        email: customer?.email ?? '',
        address: customer?.address ?? '',
        notes: customer?.notes ?? '',
      })
  }, [open, customer, reset])
  const save = useMutation({
    mutationFn: async (v: V) => {
      const row = {
        name: v.name,
        phone: v.phone || null,
        email: v.email || null,
        address: v.address || null,
        notes: v.notes || null,
      }
      const q = customer
        ? supabase.from('customers').update(row).eq('id', customer.id).eq('org_id', orgId)
        : supabase.from('customers').insert({ ...row, org_id: orgId })
      const { data, error } = await q.select().single()
      if (error) throw error
      return data as Customer
    },
    onSuccess: (c) => {
      void qc.invalidateQueries({ queryKey: ['customers', orgId] })
      toast.success('Cliente salvo')
      onSaved?.(c)
      onOpenChange(false)
    },
    onError: (e) => toast.error(explainError(e)),
  })
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={customer ? 'Editar cliente' : 'Novo cliente'}
      footer={
        <Button form="customer-form" type="submit" className="w-full" size="lg" loading={save.isPending}>
          Salvar cliente
        </Button>
      }
    >
      <form
        id="customer-form"
        onSubmit={handleSubmit((v) => save.mutate(v))}
        className="space-y-4 pt-1"
        noValidate
      >
        <Field label="Nome" htmlFor="c-name" error={errors.name?.message}>
          <Input id="c-name" autoComplete="off" {...register('name')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Telefone" htmlFor="c-phone">
            <Input id="c-phone" type="tel" inputMode="tel" {...register('phone')} />
          </Field>
          <Field label="E-mail" htmlFor="c-mail" error={errors.email?.message}>
            <Input id="c-mail" type="email" inputMode="email" {...register('email')} />
          </Field>
        </div>
        <Field label="Endereço" htmlFor="c-addr">
          <Input id="c-addr" {...register('address')} />
        </Field>
        <Field label="Observações" htmlFor="c-notes">
          <Textarea id="c-notes" {...register('notes')} />
        </Field>
      </form>
    </Sheet>
  )
}

export default function Customers() {
  const { orgId, isAdmin } = useOrg()
  const qc = useQueryClient()
  const [sp, setSp] = useSearchParams()
  const { data, isLoading, error, refetch } = useCustomers(orgId)
  const { data: stats = [] } = useCustomerStats(orgId)
  const { data: orders = [] } = useOrders(orgId)
  const [q, setQ] = useState(sp.get('q') ?? '')
  const [edit, setEdit] = useState<Customer | null>(null)
  const [creating, setCreating] = useState(sp.get('novo') === '1')
  const [sel, setSel] = useState<Customer | null>(null)
  const [del, setDel] = useState<Customer | null>(null)
  useEffect(() => {
    if (sp.get('novo') === '1') {
      setCreating(true)
      setSp({}, { replace: true })
    }
  }, [sp, setSp])

  const statMap = useMemo(() => Object.fromEntries(stats.map((s) => [s.customer_id, s])), [stats])
  const list = useMemo(() => {
    const t = q.trim().toLowerCase()
    return (data ?? []).filter(
      (c) =>
        !t || c.name.toLowerCase().includes(t) || c.phone?.includes(t) || c.email?.toLowerCase().includes(t),
    )
  }, [data, q])

  const remove = useMutation({
    mutationFn: async (c: Customer) => {
      const { error } = await supabase.from('customers').delete().eq('id', c.id).eq('org_id', orgId)
      if (error) throw error
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['customers', orgId] })
      setSel(null)
      toast.success('Cliente excluído')
    },
    onError: (e) => toast.error(explainError(e)),
  })
  const add = (
    <Button onClick={() => setCreating(true)}>
      <Plus className="size-4" /> Novo cliente
    </Button>
  )
  const history = sel ? orders.filter((o) => o.customer_id === sel.id) : []

  return (
    <>
      <PageHeader title="Clientes" subtitle={data ? `${data.length} cadastrados` : undefined} actions={add} />
      <BottomSearch value={q} onChange={setQ} placeholder="Buscar cliente" className="mb-4" />
      {error ? (
        <ErrorState error={error} onRetry={() => refetch()} />
      ) : isLoading ? (
        <ListSkeleton />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Users}
          title={data?.length ? 'Nenhum cliente encontrado' : 'Nenhum cliente ainda'}
          description="Cadastre clientes para acompanhar o histórico de pedidos e o total gasto."
          action={!data?.length ? add : undefined}
        />
      ) : (
        <ul className="grid gap-2.5 pb-28 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((c) => {
            const s = statMap[c.id]
            return (
              <li key={c.id}>
                <button
                  onClick={() => setSel(c)}
                  className="flex w-full items-center gap-3 rounded-lg border bg-card p-3.5 text-left shadow-soft active:scale-[0.99]"
                >
                  <span
                    className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-base font-bold text-primary-foreground dark:bg-accent dark:text-accent-foreground"
                    aria-hidden
                  >
                    {c.name.slice(0, 1).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{c.name}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {c.phone ?? c.email ?? 'sem contato'}
                    </span>
                  </span>
                  <span className="tnum text-right">
                    <span className="block text-sm font-extrabold">{formatMoney(s?.total_spent ?? 0)}</span>
                    <span className="text-xs text-muted-foreground">{s?.orders ?? 0} pedidos</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}

      <CustomerSheet
        open={creating || !!edit}
        onOpenChange={(o) => {
          if (!o) {
            setCreating(false)
            setEdit(null)
          }
        }}
        customer={edit}
      />
      <Sheet
        open={!!sel && !edit}
        onOpenChange={(o) => !o && setSel(null)}
        title={sel?.name ?? ''}
        description={sel ? `Cliente desde ${formatDate(sel.created_at)}` : undefined}
        footer={
          sel && (
            <div className="flex gap-2">
              <Button
                className="flex-1"
                variant="outline"
                onClick={() => {
                  setEdit(sel)
                }}
              >
                Editar
              </Button>
              <Button asChild className="flex-1">
                <Link to={`/pedidos/novo?cliente=${sel.id}`}>Novo pedido</Link>
              </Button>
              {isAdmin && (
                <Button
                  variant="destructive-soft"
                  size="icon"
                  aria-label="Excluir cliente"
                  onClick={() => setDel(sel)}
                >
                  <Trash2 className="size-5" />
                </Button>
              )}
            </div>
          )
        }
      >
        {sel && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-muted p-3">
                <p className="text-xs text-muted-foreground">Total gasto</p>
                <p className="tnum text-xl font-extrabold">
                  {formatMoney(statMap[sel.id]?.total_spent ?? 0)}
                </p>
              </div>
              <div className="rounded-lg bg-muted p-3">
                <p className="text-xs text-muted-foreground">Pedidos</p>
                <p className="tnum text-xl font-extrabold">{statMap[sel.id]?.orders ?? 0}</p>
              </div>
            </div>
            <div className="space-y-1 text-sm">
              {sel.phone && (
                <p className="flex items-center gap-2">
                  <Phone className="size-4 text-muted-foreground" /> {sel.phone}
                </p>
              )}
              {sel.email && (
                <p className="flex items-center gap-2">
                  <Mail className="size-4 text-muted-foreground" /> {sel.email}
                </p>
              )}
              {sel.address && <p className="text-muted-foreground">{sel.address}</p>}
              {sel.notes && <p className="rounded-md bg-muted p-2 text-muted-foreground">{sel.notes}</p>}
            </div>
            <h3 className="text-sm font-bold">Histórico de pedidos</h3>
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nenhum pedido ainda.</p>
            ) : (
              <ul className="divide-y">
                {history.slice(0, 20).map((o) => (
                  <li key={o.id}>
                    <Link
                      to={`/pedidos/${o.id}`}
                      className="flex min-h-12 items-center justify-between gap-2"
                    >
                      <span className="tnum font-semibold">
                        #{o.number}{' '}
                        <span className="font-normal text-muted-foreground">{formatDate(o.created_at)}</span>
                      </span>
                      <span className="flex items-center gap-2">
                        <StatusBadge status={o.status} />
                        <b className="tnum">{formatMoney(o.total)}</b>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Sheet>
      <ConfirmDialog
        open={!!del}
        onOpenChange={(o) => !o && setDel(null)}
        danger
        title="Excluir cliente?"
        description="Os pedidos dele continuam, mas sem vínculo com o cliente."
        confirmLabel="Excluir"
        onConfirm={() => remove.mutateAsync(del!)}
      />
    </>
  )
}
