import { useQuery } from '@tanstack/react-query'
import { fetchAll, supabase } from './supabase'
import type {
  Category,
  Customer,
  DashboardData,
  Invite,
  Member,
  Order,
  OrderEvent,
  OrderItem,
  Product,
  StockMovement,
  Unit,
} from './types'

const tz = 'America/Sao_Paulo'
const unwrap = <T>(r: { data: T | null; error: { message: string } | null }): T => {
  if (r.error) throw new Error(r.error.message)
  return r.data as T
}

export const useProducts = (orgId: string) =>
  useQuery({
    queryKey: ['products', orgId],
    queryFn: () =>
      fetchAll<Product>((a, b) =>
        supabase.from('products').select('*').eq('org_id', orgId).order('name').range(a, b),
      ),
  })

export const useOrders = (orgId: string) =>
  useQuery({
    queryKey: ['orders', orgId],
    queryFn: () =>
      fetchAll<Order>((a, b) =>
        supabase
          .from('orders')
          .select('*, customers(name)')
          .eq('org_id', orgId)
          .order('created_at', { ascending: false })
          .range(a, b),
      ),
  })

export const useOrder = (orgId: string, id: string | undefined) =>
  useQuery({
    queryKey: ['order', orgId, id],
    enabled: !!id,
    queryFn: async () => {
      const [o, items, events] = await Promise.all([
        supabase
          .from('orders')
          .select('*, customers(name, phone, email, address)')
          .eq('id', id!)
          .eq('org_id', orgId)
          .single(),
        supabase.from('order_items').select('*').eq('order_id', id!).order('product_name'),
        supabase.from('order_events').select('*').eq('order_id', id!).order('created_at'),
      ])
      return {
        order: unwrap(o) as Order & {
          customers: {
            name: string
            phone: string | null
            email: string | null
            address: string | null
          } | null
        },
        items: unwrap(items) as OrderItem[],
        events: unwrap(events) as OrderEvent[],
      }
    },
  })

export const useCustomers = (orgId: string) =>
  useQuery({
    queryKey: ['customers', orgId],
    queryFn: () =>
      fetchAll<Customer>((a, b) =>
        supabase.from('customers').select('*').eq('org_id', orgId).order('name').range(a, b),
      ),
  })

export const useCustomerStats = (orgId: string) =>
  useQuery({
    queryKey: ['customer-stats', orgId],
    queryFn: async () =>
      unwrap(await supabase.rpc('customer_stats', { p_org: orgId })) as {
        customer_id: string
        orders: number
        total_spent: number
        last_order: string
      }[],
  })

export const useMovements = (orgId: string, opts: { productId?: string; limit?: number } = {}) =>
  useQuery({
    queryKey: ['movements', orgId, opts],
    queryFn: async () => {
      let q = supabase
        .from('stock_movements')
        .select('*, products(name, sku, unit)')
        .eq('org_id', orgId)
        .order('created_at', { ascending: false })
        .limit(opts.limit ?? 200)
      if (opts.productId) q = q.eq('product_id', opts.productId)
      return unwrap(await q) as StockMovement[]
    },
  })

export const useCategories = (orgId: string) =>
  useQuery({
    queryKey: ['categories', orgId],
    queryFn: async () =>
      unwrap(await supabase.from('categories').select('*').eq('org_id', orgId).order('name')) as Category[],
  })

export const useUnits = (orgId: string) =>
  useQuery({
    queryKey: ['units', orgId],
    queryFn: async () =>
      unwrap(await supabase.from('units').select('*').eq('org_id', orgId).order('code')) as Unit[],
  })

export const useMembers = (orgId: string) =>
  useQuery({
    queryKey: ['members', orgId],
    queryFn: async () =>
      unwrap(await supabase.from('members').select('*').eq('org_id', orgId).order('created_at')) as Member[],
  })

export const useProfiles = (orgId: string) =>
  useQuery({
    queryKey: ['profiles', orgId],
    queryFn: async () => {
      const rows = unwrap(await supabase.from('profiles').select('id, full_name')) as {
        id: string
        full_name: string | null
      }[]
      return Object.fromEntries(rows.map((r) => [r.id, r.full_name ?? 'Usuário']))
    },
  })

export const useInvites = (orgId: string, enabled: boolean) =>
  useQuery({
    queryKey: ['invites', orgId],
    enabled,
    queryFn: async () =>
      unwrap(
        await supabase
          .from('invites')
          .select('*')
          .eq('org_id', orgId)
          .is('accepted_at', null)
          .order('created_at', { ascending: false }),
      ) as Invite[],
  })

export const useDashboard = (orgId: string, days: number) =>
  useQuery({
    queryKey: ['dashboard', orgId, days],
    queryFn: async () =>
      unwrap(await supabase.rpc('dashboard_data', { p_org: orgId, p_days: days, p_tz: tz })) as DashboardData,
  })

export const useReport = (orgId: string, from: string, to: string, group: 'day' | 'product' | 'customer') =>
  useQuery({
    queryKey: ['report', orgId, from, to, group],
    queryFn: async () =>
      unwrap(
        await supabase.rpc('report_sales', {
          p_org: orgId,
          p_from: from,
          p_to: to,
          p_group: group,
          p_tz: tz,
        }),
      ) as {
        key: string
        label: string
        orders: number
        quantity: number
        revenue: number
      }[],
  })

export const useNoTurnover = (orgId: string, days = 60) =>
  useQuery({
    queryKey: ['no-turnover', orgId, days],
    queryFn: async () =>
      unwrap(await supabase.rpc('products_without_turnover', { p_org: orgId, p_days: days })) as {
        id: string
        name: string
        sku: string | null
        stock: number
        unit: string
        last_exit: string | null
      }[],
  })
