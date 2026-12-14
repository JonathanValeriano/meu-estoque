import type { MovementType, OrderStatus, Role } from './types'

/** Arredonda para 2 casas evitando erros de ponto flutuante (ex.: 1.005). */
export const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export interface LineInput {
  quantity: number
  unit_price: number
  discount_pct?: number
}

/** Mesma fórmula da função save_order no banco: qtd × preço × (1 − desc%) */
export function lineTotal({ quantity, unit_price, discount_pct = 0 }: LineInput): number {
  return round2(quantity * unit_price * (1 - discount_pct / 100))
}

export function orderTotals(items: LineInput[], shipping = 0) {
  const subtotal = round2(items.reduce((s, i) => s + lineTotal(i), 0))
  const discount = round2(items.reduce((s, i) => s + i.quantity * i.unit_price, 0) - subtotal)
  return { subtotal, discount, shipping, total: round2(subtotal + shipping) }
}

/** Operador não edita preços: preço do catálogo e desconto zerado (espelha o banco). */
export function enforceRolePricing<T extends LineInput>(role: Role, item: T, catalogPrice: number): T {
  return role === 'operator' ? { ...item, unit_price: catalogPrice, discount_pct: 0 } : item
}

// ---------- status ----------
export const STATUS_FLOW: OrderStatus[] = ['draft', 'confirmed', 'picking', 'shipped', 'delivered']
const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  draft: ['confirmed', 'cancelled'],
  confirmed: ['picking', 'cancelled'],
  picking: ['shipped', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: [],
  cancelled: [],
}
export const nextStatuses = (s: OrderStatus) => TRANSITIONS[s]
export const canTransition = (from: OrderStatus, to: OrderStatus) => TRANSITIONS[from].includes(to)
export const nextStep = (s: OrderStatus): OrderStatus | null =>
  TRANSITIONS[s].find((t) => t !== 'cancelled') ?? null

export const STATUS_LABEL: Record<OrderStatus, string> = {
  draft: 'Rascunho',
  confirmed: 'Confirmado',
  picking: 'Em separação',
  shipped: 'Enviado',
  delivered: 'Entregue',
  cancelled: 'Cancelado',
}
export const STATUS_TONE: Record<
  OrderStatus,
  'neutral' | 'info' | 'warning' | 'accent' | 'success' | 'danger'
> = {
  draft: 'neutral',
  confirmed: 'info',
  picking: 'warning',
  shipped: 'accent',
  delivered: 'success',
  cancelled: 'danger',
}
export const NEXT_ACTION_LABEL: Partial<Record<OrderStatus, string>> = {
  confirmed: 'Confirmar pedido',
  picking: 'Iniciar separação',
  shipped: 'Marcar como enviado',
  delivered: 'Marcar como entregue',
}

export const MOVEMENT_LABEL: Record<MovementType, string> = {
  entry: 'Entrada',
  exit: 'Saída',
  adjustment: 'Ajuste',
  return: 'Devolução',
  loss: 'Perda',
}
export const ROLE_LABEL: Record<Role, string> = {
  owner: 'Dono',
  admin: 'Administrador',
  operator: 'Operador',
}
export const CHANNELS = ['Balcão', 'WhatsApp', 'Site', 'Telefone', 'Marketplace', 'Outro']
export const PAYMENTS = [
  'Pix',
  'Dinheiro',
  'Cartão de crédito',
  'Cartão de débito',
  'Boleto',
  'Transferência',
  'A prazo',
]

// ---------- estoque ----------
export interface StockCheck {
  productId: string
  name: string
  available: number
  required: number
}

/**
 * Soma a necessidade por produto e devolve os itens sem saldo suficiente.
 * Com allowNegative = true, nunca bloqueia (configuração da organização).
 */
export function findShortages(
  items: { product_id: string; name: string; quantity: number }[],
  stockByProduct: Record<string, number>,
  allowNegative = false,
): StockCheck[] {
  if (allowNegative) return []
  const need = new Map<string, { name: string; qty: number }>()
  for (const i of items) {
    const cur = need.get(i.product_id)
    need.set(i.product_id, { name: i.name, qty: (cur?.qty ?? 0) + i.quantity })
  }
  return [...need.entries()]
    .map(([productId, { name, qty }]) => ({
      productId,
      name,
      available: stockByProduct[productId] ?? 0,
      required: qty,
    }))
    .filter((s) => s.required > s.available)
}

export interface Movement {
  productId: string
  type: MovementType
  quantity: number // com sinal
}

/** Sinal correto da movimentação a partir de uma quantidade absoluta. */
export function signedQuantity(type: MovementType, qty: number): number {
  if (type === 'entry' || type === 'return') return Math.abs(qty)
  if (type === 'exit' || type === 'loss') return -Math.abs(qty)
  return qty
}

/** Saldo = soma das movimentações (regra central do estoque). */
export function balanceFromMovements(movements: Movement[]): Record<string, number> {
  const out: Record<string, number> = {}
  for (const m of movements) out[m.productId] = round3((out[m.productId] ?? 0) + m.quantity)
  return out
}
export const round3 = (n: number) => Math.round((n + Number.EPSILON) * 1000) / 1000

/** Movimentações geradas ao confirmar (baixa) ou cancelar (estorno) um pedido. */
export function orderStockMovements(
  items: { product_id: string; quantity: number }[],
  action: 'confirm' | 'cancel',
): Movement[] {
  return items.map((i) =>
    action === 'confirm'
      ? { productId: i.product_id, type: 'exit' as const, quantity: -i.quantity }
      : { productId: i.product_id, type: 'return' as const, quantity: i.quantity },
  )
}

export const isLowStock = (p: { stock: number; min_stock: number }) =>
  p.min_stock > 0 && p.stock < p.min_stock

export const isLate = (o: { status: OrderStatus; delivery_date: string | null }, today: string) =>
  !!o.delivery_date && o.delivery_date < today && ['confirmed', 'picking', 'shipped'].includes(o.status)

/** Variação percentual (0.12 = +12%); null quando não há base de comparação. */
export const pctChange = (cur: number, prev: number): number | null =>
  prev === 0 ? null : (cur - prev) / prev
