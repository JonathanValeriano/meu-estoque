import {
  balanceFromMovements,
  canTransition,
  enforceRolePricing,
  findShortages,
  isLate,
  isLowStock,
  lineTotal,
  nextStep,
  orderStockMovements,
  orderTotals,
  pctChange,
  signedQuantity,
} from './business'

describe('totais do pedido', () => {
  it('calcula linha com desconto percentual', () => {
    expect(lineTotal({ quantity: 3, unit_price: 30, discount_pct: 10 })).toBe(81)
  })
  it('evita erro de ponto flutuante', () => {
    expect(lineTotal({ quantity: 3, unit_price: 0.1 })).toBe(0.3)
    expect(lineTotal({ quantity: 1, unit_price: 1.005 })).toBe(1.01)
  })
  it('soma itens + frete e informa o desconto total', () => {
    const t = orderTotals(
      [
        { quantity: 3, unit_price: 30, discount_pct: 10 },
        { quantity: 2, unit_price: 8 },
      ],
      12.5,
    )
    expect(t).toEqual({ subtotal: 97, discount: 9, shipping: 12.5, total: 109.5 })
  })
  it('pedido vazio custa só o frete', () => {
    expect(orderTotals([], 5).total).toBe(5)
  })
  it('operador não edita preço nem desconto', () => {
    const r = enforceRolePricing('operator', { quantity: 1, unit_price: 1, discount_pct: 90 }, 30)
    expect(r).toMatchObject({ unit_price: 30, discount_pct: 0 })
    const a = enforceRolePricing('admin', { quantity: 1, unit_price: 25, discount_pct: 5 }, 30)
    expect(a).toMatchObject({ unit_price: 25, discount_pct: 5 })
  })
})

describe('máquina de status', () => {
  it('segue rascunho → confirmado → separação → enviado → entregue', () => {
    expect(nextStep('draft')).toBe('confirmed')
    expect(nextStep('confirmed')).toBe('picking')
    expect(nextStep('picking')).toBe('shipped')
    expect(nextStep('shipped')).toBe('delivered')
    expect(nextStep('delivered')).toBeNull()
  })
  it('não pula etapas nem sai de estados finais', () => {
    expect(canTransition('draft', 'shipped')).toBe(false)
    expect(canTransition('delivered', 'cancelled')).toBe(false)
    expect(canTransition('cancelled', 'draft')).toBe(false)
  })
  it('cancela de qualquer etapa aberta', () => {
    for (const s of ['draft', 'confirmed', 'picking', 'shipped'] as const)
      expect(canTransition(s, 'cancelled')).toBe(true)
  })
})

describe('baixa e estorno de estoque', () => {
  const items = [
    { product_id: 'a', quantity: 3 },
    { product_id: 'b', quantity: 2 },
  ]
  it('confirmar baixa e cancelar estorna → saldo volta ao original', () => {
    const inicial = [
      { productId: 'a', type: 'entry' as const, quantity: 10 },
      { productId: 'b', type: 'entry' as const, quantity: 3 },
    ]
    const confirmado = balanceFromMovements([...inicial, ...orderStockMovements(items, 'confirm')])
    expect(confirmado).toEqual({ a: 7, b: 1 })
    const cancelado = balanceFromMovements([
      ...inicial,
      ...orderStockMovements(items, 'confirm'),
      ...orderStockMovements(items, 'cancel'),
    ])
    expect(cancelado).toEqual({ a: 10, b: 3 })
  })
  it('sinal das movimentações', () => {
    expect(signedQuantity('entry', 5)).toBe(5)
    expect(signedQuantity('loss', 5)).toBe(-5)
    expect(signedQuantity('exit', -5)).toBe(-5)
    expect(signedQuantity('adjustment', -2)).toBe(-2)
  })
  it('bloqueia confirmar sem saldo (somando linhas repetidas do mesmo produto)', () => {
    const s = findShortages(
      [
        { product_id: 'a', name: 'Café', quantity: 6 },
        { product_id: 'a', name: 'Café', quantity: 5 },
      ],
      { a: 10 },
    )
    expect(s).toEqual([{ productId: 'a', name: 'Café', available: 10, required: 11 }])
  })
  it('permite estoque negativo quando configurado', () => {
    expect(findShortages([{ product_id: 'a', name: 'Café', quantity: 99 }], { a: 1 }, true)).toEqual([])
  })
  it('produto desconhecido tem saldo 0', () => {
    expect(findShortages([{ product_id: 'x', name: 'X', quantity: 1 }], {})).toHaveLength(1)
  })
})

describe('alertas', () => {
  it('estoque baixo só quando há mínimo definido e saldo abaixo', () => {
    expect(isLowStock({ stock: 2, min_stock: 5 })).toBe(true)
    expect(isLowStock({ stock: 5, min_stock: 5 })).toBe(false)
    expect(isLowStock({ stock: 0, min_stock: 0 })).toBe(false)
  })
  it('pedido atrasado: entrega vencida e ainda em andamento', () => {
    expect(isLate({ status: 'picking', delivery_date: '2026-01-01' }, '2026-01-02')).toBe(true)
    expect(isLate({ status: 'delivered', delivery_date: '2026-01-01' }, '2026-01-02')).toBe(false)
    expect(isLate({ status: 'draft', delivery_date: '2026-01-01' }, '2026-01-02')).toBe(false)
  })
  it('variação percentual', () => {
    expect(pctChange(120, 100)).toBeCloseTo(0.2)
    expect(pctChange(10, 0)).toBeNull()
  })
})
