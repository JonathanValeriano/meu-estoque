import { NavLink } from 'react-router-dom'
import { ChevronsLeft, LogOut } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useUi } from '@/lib/theme'
import { useAuth } from '@/features/auth/AuthProvider'
import { Logo } from './Logo'
import { SIDEBAR } from './nav'

export function Sidebar() {
  const { sidebarCollapsed: collapsed, toggleSidebar } = useUi()
  const { org, user, signOut } = useAuth()
  return (
    <aside
      className={cn(
        'no-print sticky top-0 hidden h-dvh shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-[width] duration-200 lg:flex',
        collapsed ? 'w-[72px]' : 'w-64',
      )}
    >
      <div className={cn('flex h-16 items-center px-4', collapsed && 'justify-center px-0')}>
        <Logo compact={collapsed} className="text-sidebar-foreground" />
      </div>
      {!collapsed && org && (
        <p className="mx-4 mb-2 truncate rounded-lg bg-sidebar-border/60 px-3 py-2 text-xs font-semibold text-sidebar-muted">
          {org.name}
        </p>
      )}
      <nav aria-label="Navegação principal" className="flex-1 space-y-1 px-3 py-2">
        {SIDEBAR.map((it) => (
          <NavLink
            key={it.to}
            to={it.to}
            end={it.to === '/'}
            title={collapsed ? it.label : undefined}
            className={({ isActive }) =>
              cn(
                'group relative flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-sidebar-muted transition-colors hover:bg-sidebar-border/70 hover:text-sidebar-foreground',
                collapsed && 'justify-center px-0',
                isActive && 'bg-sidebar-border text-sidebar-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                {isActive && <span className="absolute -left-3 h-6 w-1.5 rounded-r-full bg-accent" />}
                <it.icon className={cn('size-5 shrink-0', isActive && 'text-accent')} aria-hidden />
                {!collapsed && it.label}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      <div className="space-y-1 border-t border-sidebar-border p-3">
        {!collapsed && <p className="truncate px-2 pb-1 text-xs text-sidebar-muted">{user?.email}</p>}
        <button
          onClick={signOut}
          className={cn(
            'flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-sidebar-muted hover:bg-sidebar-border/70 hover:text-sidebar-foreground',
            collapsed && 'justify-center px-0',
          )}
          title="Sair"
        >
          <LogOut className="size-5" aria-hidden /> {!collapsed && 'Sair'}
        </button>
        <button
          onClick={toggleSidebar}
          aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
          className={cn(
            'flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-sidebar-muted hover:bg-sidebar-border/70 hover:text-sidebar-foreground',
            collapsed && 'justify-center px-0',
          )}
        >
          <ChevronsLeft
            className={cn('size-5 transition-transform', collapsed && 'rotate-180')}
            aria-hidden
          />{' '}
          {!collapsed && 'Recolher'}
        </button>
      </div>
    </aside>
  )
}
