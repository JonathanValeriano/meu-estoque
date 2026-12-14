export type Role = 'owner' | 'admin' | 'operator'
export type OrderStatus = 'draft' | 'confirmed' | 'picking' | 'shipped' | 'delivered' | 'cancelled'
export type MovementType = 'entry' | 'exit' | 'adjustment' | 'return' | 'loss'

export interface Organization {
  id: string
  name: string
  currency: string
  allow_negative_stock: boolean
  default_min_stock: number
}
export interface Member {
  org_id: string
  user_id: string
  role: Role
  created_at: string
  profiles?: { full_name: string | null } | null
}
export interface Invite {
  id: string
  org_id: string
  email: string
  role: Role
  created_at: string
  expires_at: string
  accepted_at: string | null
}
export interface Category {
  id: string
  org_id: string
  name: string
}
export interface Unit {
  id: string
  org_id: string
  code: string
  name: string
}
export interface Product {
  id: string
  org_id: string
  name: string
  sku: string | null
  barcode: string | null
  category_id: string | null
  unit: string
  cost: number
  price: number
  stock: number
  min_stock: number
  location: string | null
  photo_path: string | null
  active: boolean
  parent_id: string | null
  variant_label: string | null
  created_at: string
}
export interface StockMovement {
  id: string
  org_id: string
  product_id: string
  type: MovementType
  quantity: number
  balance_after: number | null
  reason: string
  user_id: string | null
  order_id: string | null
  created_at: string
  products?: { name: string; sku: string | null; unit: string } | null
}
export interface Customer {
  id: string
  org_id: string
  name: string
  phone: string | null
  email: string | null
  address: string | null
  notes: string | null
  created_at: string
}
export interface Order {
  id: string
  org_id: string
  number: number
  customer_id: string | null
  status: OrderStatus
  channel: string | null
  payment_method: string | null
  delivery_date: string | null
  shipping: number
  notes: string | null
  subtotal: number
  total: number
  stock_reserved: boolean
  confirmed_at: string | null
  created_at: string
  updated_at: string
  customers?: { name: string } | null
}
export interface OrderItem {
  id: string
  order_id: string
  product_id: string
  product_name: string
  sku: string | null
  quantity: number
  unit_price: number
  discount_pct: number
  total: number
}
export interface OrderEvent {
  id: string
  order_id: string
  kind: 'created' | 'status' | 'edit'
  from_status: OrderStatus | null
  to_status: OrderStatus | null
  note: string | null
  user_id: string | null
  created_at: string
}
export interface DashboardData {
  orders_today: number
  revenue: number
  revenue_prev: number
  orders_count: number
  orders_prev: number
  pending: number
  low_stock: number
  stock_value: number
  series: { day: string; orders: number; revenue: number }[]
  top_products: { name: string; quantity: number; revenue: number }[]
  by_status: Partial<Record<OrderStatus, number>>
  low_stock_items: {
    id: string
    name: string
    sku: string | null
    stock: number
    min_stock: number
    unit: string
  }[]
  late_orders: {
    id: string
    number: number
    delivery_date: string
    status: OrderStatus
    customer_name: string | null
  }[]
}
