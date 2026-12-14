import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { useOrg } from '@/features/auth/AuthProvider'
import { MOVEMENT_LABEL } from '@/lib/business'
import { explainError } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import type { MovementType, Product } from '@/lib/types'
import { Button } from '@/components/ui/button'
import { Field, Input, Select } from '@/components/ui/input'
import { Sheet } from '@/components/ui/sheet'

const schema = z
  .object({
    type: z.enum(['entry', 'exit', 'adjustment', 'return', 'loss']),
    quantity: z.number({ error: 'Informe a quantidade' }),
    reason: z.string().trim().min(3, 'Informe o motivo (mín. 3 letras)').max(200),
  })
  .refine((v) => (v.type === 'adjustment' ? v.quantity !== 0 : v.quantity > 0), {
    path: ['quantity'],
    message: 'Informe uma quantidade maior que zero',
  })
type V = z.infer<typeof schema>

export const REASON_HINT: Record<MovementType, string> = {
  entry: 'Ex.: Compra do fornecedor',
  exit: 'Ex.: Venda balcão',
  adjustment: 'Ex.: Diferença na contagem (use − para reduzir)',
  return: 'Ex.: Devolução do cliente',
  loss: 'Ex.: Produto vencido / avariado',
}

export function MovementSheet({
  product,
  onClose,
  defaultType = 'entry',
}: {
  product: Product | null
  onClose: () => void
  defaultType?: MovementType
}) {
  const { orgId } = useOrg()
  const qc = useQueryClient()
  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<V>({ resolver: zodResolver(schema) })
  useEffect(() => {
    if (product) reset({ type: defaultType, quantity: undefined as unknown as number, reason: '' })
  }, [product, defaultType, reset])
  const type = watch('type')
  const save = useMutation({
    mutationFn: async (v: V) => {
      const { error } = await supabase.rpc('record_movement', {
        p_product: product!.id,
        p_type: v.type,
        p_qty: v.quantity,
        p_reason: v.reason,
      })
      if (error) throw error
    },
    onSuccess: () => {
      for (const k of ['products', 'movements', 'dashboard'])
        void qc.invalidateQueries({ queryKey: [k, orgId] })
      toast.success('Movimentação registrada')
      onClose()
    },
    onError: (e) => toast.error(explainError(e)),
  })
  return (
    <Sheet
      open={!!product}
      onOpenChange={(o) => !o && onClose()}
      title="Movimentar estoque"
      description={product ? `${product.name} · saldo ${product.stock} ${product.unit}` : undefined}
      footer={
        <Button form="mov-form" type="submit" size="lg" className="w-full" loading={save.isPending}>
          Registrar
        </Button>
      }
    >
      <form
        id="mov-form"
        onSubmit={handleSubmit((v) => save.mutate(v))}
        className="space-y-4 pt-1"
        noValidate
      >
        <Field label="Tipo" htmlFor="m-type">
          <Select id="m-type" {...register('type')}>
            {(Object.keys(MOVEMENT_LABEL) as MovementType[]).map((t) => (
              <option key={t} value={t}>
                {MOVEMENT_LABEL[t]}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Quantidade" htmlFor="m-qty" error={errors.quantity?.message}>
          <Input
            id="m-qty"
            type="number"
            step="any"
            inputMode="decimal"
            autoFocus
            {...register('quantity', { valueAsNumber: true })}
          />
        </Field>
        <Field label="Motivo" htmlFor="m-reason" error={errors.reason?.message}>
          <Input id="m-reason" placeholder={REASON_HINT[type ?? 'entry']} {...register('reason')} />
        </Field>
      </form>
    </Sheet>
  )
}
