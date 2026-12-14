import type { Page, Route } from '@playwright/test'

/** Backend Supabase simulado (dados 100% fictícios) para o smoke test visual. */
const ORG = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Mercearia Exemplo',
  currency: 'BRL',
  allow_negative_stock: false,
  default_min_stock: 0,
}
const day = (n: number) => new Date(Date.now() - n * 864e5).toISOString()
const ymd = (n: number) => day(n).slice(0, 10)

export const products = [
  {
    id: 'p1',
    org_id: ORG.id,
    name: 'Café torrado 500g',
    sku: 'CAF-500',
    barcode: '7890000000017',
    category_id: null,
    unit: 'un',
    cost: 18.9,
    price: 29.9,
    stock: 3,
    min_stock: 8,
    location: 'Corredor 1',
    photo_path: null,
    active: true,
    parent_id: null,
    variant_label: null,
    created_at: day(30),
  },
  {
    id: 'p2',
    org_id: ORG.id,
    name: 'Açúcar refinado 1kg',
    sku: 'ACU-001',
    barcode: null,
    category_id: null,
    unit: 'un',
    cost: 3.2,
    price: 5.9,
    stock: 120,
    min_stock: 20,
    location: null,
    photo_path: null,
    active: true,
    parent_id: null,
    variant_label: null,
    created_at: day(30),
  },
  {
    id: 'p3',
    org_id: ORG.id,
    name: 'Azeite extravirgem 500ml',
    sku: 'AZE-500',
    barcode: null,
    category_id: null,
    unit: 'un',
    cost: 22,
    price: 39.9,
    stock: 40,
    min_stock: 10,
    location: 'Corredor 2',
    photo_path: null,
    active: true,
    parent_id: null,
    variant_label: null,
    created_at: day(30),
  },
]
const customers = [
  {
    id: 'c1',
    org_id: ORG.id,
    name: 'Cliente Exemplo 01',
    phone: '(11) 99999-0001',
    email: 'cliente01@example.com',
    address: 'Rua Exemplo, 100',
    notes: null,
    created_at: day(40),
  },
  {
    id: 'c2',
    org_id: ORG.id,
    name: 'Cliente Exemplo 02',
    phone: null,
    email: null,
    address: null,
    notes: null,
    created_at: day(20),
  },
]
const statuses = ['draft', 'confirmed', 'picking', 'shipped', 'delivered', 'cancelled'] as const
export const orders = Array.from({ length: 12 }, (_, i) => ({
  id: `o${i + 1}`,
  org_id: ORG.id,
  number: 100 + i,
  customer_id: i % 3 === 2 ? null : customers[i % 2].id,
  status: statuses[i % 6],
  channel: 'WhatsApp',
  payment_method: 'Pix',
  delivery_date: ymd(i % 4 === 0 ? 3 : -2),
  shipping: 10,
  notes: null,
  subtotal: 100 + i * 12,
  total: 110 + i * 12,
  stock_reserved: false,
  confirmed_at: day(i),
  created_at: day(i),
  updated_at: day(i),
  customers: i % 3 === 2 ? null : { name: customers[i % 2].name },
}))
const dashboard = {
  orders_today: 4,
  revenue: 18420.5,
  revenue_prev: 15200,
  orders_count: 63,
  orders_prev: 55,
  pending: 9,
  low_stock: 2,
  stock_value: 48210.9,
  series: Array.from({ length: 7 }, (_, i) => ({
    day: ymd(6 - i),
    orders: 3 + ((i * 5) % 7),
    revenue: 1800 + ((i * 731) % 2200),
  })),
  top_products: [
    { name: 'Café torrado 500g', quantity: 80, revenue: 2392 },
    { name: 'Azeite extravirgem 500ml', quantity: 34, revenue: 1356 },
    { name: 'Açúcar refinado 1kg', quantity: 120, revenue: 708 },
  ],
  by_status: { draft: 2, confirmed: 5, picking: 3, shipped: 2, delivered: 12, cancelled: 1 },
  low_stock_items: [
    { id: 'p1', name: 'Café torrado 500g', sku: 'CAF-500', stock: 3, min_stock: 8, unit: 'un' },
  ],
  late_orders: [
    { id: 'o1', number: 100, delivery_date: ymd(3), status: 'picking', customer_name: 'Cliente Exemplo 01' },
  ],
}

const json = (route: Route, body: unknown, single = false) => {
  const h = route.request().headers()
  const obj = single || (h['accept'] ?? '').includes('vnd.pgrst.object')
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify(obj && Array.isArray(body) ? body[0] : body),
    headers: { 'content-range': '0-99/*' },
  })
}

export async function mockSupabase(page: Page) {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url')
  const user = {
    id: 'u1',
    aud: 'authenticated',
    role: 'authenticated',
    email: 'demo@example.com',
    app_metadata: {},
    user_metadata: {},
    created_at: day(100),
  }
  const token = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'u1', exp: Math.floor(Date.now() / 1000) + 86400, role: 'authenticated' })}.sig`
  const session = {
    access_token: token,
    refresh_token: 'r',
    token_type: 'bearer',
    expires_in: 86400,
    expires_at: Math.floor(Date.now() / 1000) + 86400,
    user,
  }
  await page.addInitScript((s) => localStorage.setItem('sb-mock-auth-token', JSON.stringify(s)), session)
  await page.route('**/auth/v1/**', (r) => json(r, user, true))
  await page.route('**/rest/v1/**', (r) => {
    const u = new URL(r.request().url())
    const t = u.pathname.replace('/rest/v1/', '')
    if (r.request().method() !== 'GET' && !t.startsWith('rpc/')) return json(r, [])
    switch (t) {
      case 'members':
        return json(r, [
          { org_id: ORG.id, role: 'owner', user_id: 'u1', created_at: day(90), organizations: ORG },
        ])
      case 'rpc/accept_pending_invites':
        return json(r, 0)
      case 'rpc/dashboard_data':
        return json(r, dashboard, true)
      case 'rpc/customer_stats':
        return json(r, [{ customer_id: 'c1', orders: 7, total_spent: 2310.4, last_order: day(1) }])
      case 'rpc/report_sales':
        return json(r, [{ key: '1', label: '10/12/2026', orders: 4, quantity: 12, revenue: 880 }])
      case 'rpc/products_without_turnover':
        return json(r, [])
      case 'products':
        return json(r, products)
      case 'orders':
        return json(r, orders)
      case 'customers':
        return json(r, customers)
      case 'stock_movements':
        return json(r, [
          {
            id: 'm1',
            org_id: ORG.id,
            product_id: 'p1',
            type: 'entry',
            quantity: 10,
            balance_after: 10,
            reason: 'Compra inicial',
            user_id: 'u1',
            order_id: null,
            created_at: day(2),
            products: { name: 'Café torrado 500g', sku: 'CAF-500', unit: 'un' },
          },
        ])
      case 'profiles':
        return json(r, [{ id: 'u1', full_name: 'Usuário Demo' }])
      default:
        return json(r, [])
    }
  })
  await page.route('**/realtime/**', (r) => r.abort())
}
