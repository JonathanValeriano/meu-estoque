import {
  BarChart3,
  Boxes,
  Home,
  LayoutGrid,
  MoreHorizontal,
  PackagePlus,
  ScanLine,
  Settings,
  ShoppingBag,
  ClipboardCheck,
  Users,
  type LucideIcon,
} from 'lucide-react'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  /** atalhos do long-press */
  quick?: { label: string; to: string }[]
}

export const TABS: NavItem[] = [
  {
    to: '/',
    label: 'Início',
    icon: Home,
    quick: [{ label: 'Pedidos atrasados', to: '/pedidos?atrasados=1' }],
  },
  {
    to: '/pedidos',
    label: 'Pedidos',
    icon: ShoppingBag,
    quick: [
      { label: 'Novo pedido', to: '/pedidos/novo' },
      { label: 'Pendentes', to: '/pedidos?status=confirmed' },
    ],
  },
  {
    to: '/estoque',
    label: 'Estoque',
    icon: Boxes,
    quick: [
      { label: 'Entrada rápida', to: '/estoque/entrada' },
      { label: 'Inventário', to: '/estoque/inventario' },
      { label: 'Escanear código', to: '/estoque/entrada?scan=1' },
    ],
  },
  {
    to: '/clientes',
    label: 'Clientes',
    icon: Users,
    quick: [{ label: 'Novo cliente', to: '/clientes?novo=1' }],
  },
]
export const MORE: NavItem = { to: '/mais', label: 'Mais', icon: MoreHorizontal }

/** Seções secundárias (drawer / "Mais") */
export const SECONDARY: NavItem[] = [
  { to: '/estoque/entrada', label: 'Entrada rápida', icon: PackagePlus },
  { to: '/estoque/inventario', label: 'Inventário', icon: ClipboardCheck },
  { to: '/estoque/entrada?scan=1', label: 'Escanear', icon: ScanLine },
  { to: '/relatorios', label: 'Relatórios', icon: BarChart3 },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
]

export const SIDEBAR: NavItem[] = [
  { to: '/', label: 'Início', icon: Home },
  { to: '/pedidos', label: 'Pedidos', icon: ShoppingBag },
  { to: '/estoque', label: 'Estoque', icon: Boxes },
  { to: '/clientes', label: 'Clientes', icon: Users },
  { to: '/relatorios', label: 'Relatórios', icon: BarChart3 },
  { to: '/configuracoes', label: 'Configurações', icon: Settings },
]

export const tabIndexFor = (pathname: string) => {
  if (pathname === '/') return 0
  const i = TABS.findIndex((t, idx) => idx > 0 && pathname.startsWith(t.to))
  return i
}
export const isTabRoot = (pathname: string) =>
  TABS.some((t) => t.to === pathname) || ['/mais', '/relatorios', '/configuracoes'].includes(pathname)
export { LayoutGrid }
