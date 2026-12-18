import { useCallback, useEffect, useState } from 'react'
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { AnimatePresence, motion } from 'framer-motion'
import * as Dialog from '@radix-ui/react-dialog'
import { Moon, Plus, Search, Sun, X } from 'lucide-react'
import { useAuth } from '@/features/auth/AuthProvider'
import { useRealtime } from '@/lib/sync'
import { resolveMode, useUi } from '@/lib/theme'
import { useDrawer, useNewOrg } from '@/lib/drawer'
import { useScrolledDown } from '@/hooks/use-scroll-dir'
import { useSwipeGestures } from '@/hooks/use-gestures'
import { Button } from '@/components/ui/button'
import { BottomNav } from './BottomNav'
import { CommandPalette } from './CommandPalette'
import { Logo } from './Logo'
import { NewOrgSheet, useSwitchOrg } from './OrgSwitcher'
import { SECONDARY, SIDEBAR, TABS, isTabRoot, tabIndexFor } from './nav'
import { OfflineBanner, SyncIndicator } from './SyncIndicator'
import { Sidebar } from './Sidebar'

export function AppShell() {
  const { org, memberships, signOut } = useAuth()
  const switchOrg = useSwitchOrg()
  const openNewOrg = useNewOrg((n) => n.set)
  const { pathname } = useLocation()
  const nav = useNavigate()
  const { mode, setMode } = useUi()
  const [cmd, setCmd] = useState(false)
  const drawer = useDrawer()
  const compact = useScrolledDown()
  useRealtime(org?.id)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmd((o) => !o)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  useEffect(() => drawer.set(false), [pathname]) // eslint-disable-line react-hooks/exhaustive-deps

  const idx = tabIndexFor(pathname)
  const onTabRoot = isTabRoot(pathname) && idx >= 0
  const go = useCallback((i: number) => TABS[i] && nav(TABS[i].to), [nav])
  const swipe = useSwipeGestures({
    enabled: onTabRoot,
    onNext: () => go(idx + 1),
    onPrev: () => go(idx - 1),
    onBack: !isTabRoot(pathname) ? () => nav(-1) : undefined,
  })

  const dark = resolveMode(mode) === 'dark'
  const showFab = ['/', '/pedidos'].includes(pathname)

  return (
    <div className="flex min-h-dvh">
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <OfflineBanner />
        {/* topbar desktop */}
        <header className="no-print glass sticky top-0 z-30 hidden h-16 items-center gap-3 border-b px-6 lg:flex">
          <button
            onClick={() => setCmd(true)}
            className="flex h-10 w-full max-w-md items-center gap-2.5 rounded-xl border bg-card px-3 text-sm text-muted-foreground hover:border-input"
          >
            <Search className="size-4" aria-hidden /> Buscar produtos, clientes, pedidos…
            <kbd className="ml-auto rounded border px-1.5 py-0.5 text-[11px]">Ctrl K</kbd>
          </button>
          <div className="ml-auto flex items-center gap-1">
            <SyncIndicator showLabel />
            <Button
              variant="ghost"
              size="icon"
              aria-label={dark ? 'Tema claro' : 'Tema escuro'}
              onClick={() => setMode(dark ? 'light' : 'dark')}
            >
              {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}
            </Button>
            <Button asChild variant="accent">
              <Link to="/pedidos/novo">
                <Plus className="size-4" /> Novo pedido
              </Link>
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1400px] flex-1 px-4 pb-40 pt-3 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
          <motion.div
            key={pathname.split('/')[1] || 'home'}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      {/* mobile */}
      <div className="no-print">
        <AnimatePresence>
          {showFab && (
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1, y: compact ? 8 : 0 }}
              exit={{ scale: 0.6, opacity: 0 }}
              className="fixed right-4 z-40 lg:hidden"
              style={{
                bottom: `calc(${pathname === '/pedidos' ? '9.5rem' : '5.75rem'} + var(--safe-bottom))`,
              }}
            >
              <Link
                to="/pedidos/novo"
                className="flex h-14 items-center gap-2 rounded-full bg-accent px-5 font-bold text-accent-foreground shadow-float active:scale-95"
              >
                <Plus className="size-5" strokeWidth={3} aria-hidden />
                {!compact && 'Novo pedido'}
                {compact && <span className="sr-only">Novo pedido</span>}
              </Link>
            </motion.div>
          )}
        </AnimatePresence>
        <BottomNav compact={compact} swipe={swipe} />
      </div>

      {/* drawer lateral: seções secundárias */}
      <Dialog.Root open={drawer.open} onOpenChange={drawer.set}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[60] bg-overlay lg:hidden" />
          <Dialog.Content asChild>
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              transition={{ type: 'spring', damping: 34, stiffness: 380 }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={{ left: 0.5, right: 0 }}
              onDragEnd={(_, i) => i.offset.x < -80 && drawer.set(false)}
              className="fixed inset-y-0 left-0 z-[61] flex w-[82%] max-w-xs flex-col bg-sidebar p-5 pt-[calc(1.25rem+var(--safe-top))] text-sidebar-foreground shadow-float lg:hidden"
            >
              <Dialog.Title className="sr-only">Menu</Dialog.Title>
              <Dialog.Description className="sr-only">Navegação secundária</Dialog.Description>
              <div className="mb-6 flex items-center justify-between">
                <Logo className="text-sidebar-foreground" />
                <Dialog.Close
                  aria-label="Fechar"
                  className="grid size-10 place-items-center rounded-full hover:bg-sidebar-border"
                >
                  <X className="size-5" />
                </Dialog.Close>
              </div>
              <div className="mb-3 space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-sidebar-muted">Empresa</p>
                {memberships.map((m) => (
                  <button
                    key={m.org_id}
                    onClick={() => {
                      switchOrg(m.org_id)
                      drawer.set(false)
                    }}
                    aria-current={m.org_id === org?.id}
                    className={`flex h-11 w-full items-center gap-2 rounded-xl px-3 text-left text-sm font-semibold ${m.org_id === org?.id ? 'bg-sidebar-border' : 'active:bg-sidebar-border'}`}
                  >
                    <span className="grid size-6 shrink-0 place-items-center rounded-md bg-accent text-xs font-extrabold text-accent-foreground">
                      {m.organizations.name.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{m.organizations.name}</span>
                  </button>
                ))}
                <button
                  onClick={() => {
                    drawer.set(false)
                    openNewOrg(true)
                  }}
                  className="flex h-11 w-full items-center gap-2 rounded-xl px-3 text-sm font-semibold text-sidebar-muted active:bg-sidebar-border"
                >
                  + Nova empresa
                </button>
              </div>
              <nav className="flex-1 space-y-1">
                {[
                  ...SIDEBAR.filter(
                    (s) => !['/', '/pedidos', '/clientes'].includes(s.to) && s.to !== '/estoque',
                  ),
                  ...SECONDARY.filter((s) => s.to !== '/relatorios' && s.to !== '/configuracoes'),
                ].map((it) => (
                  <Link
                    key={it.to}
                    to={it.to}
                    className="flex h-12 items-center gap-3 rounded-xl px-3 font-semibold active:bg-sidebar-border"
                  >
                    <it.icon className="size-5 text-accent" aria-hidden /> {it.label}
                  </Link>
                ))}
              </nav>
              <div className="space-y-1 border-t border-sidebar-border pt-3">
                <button
                  onClick={() => setMode(dark ? 'light' : 'dark')}
                  className="flex h-12 w-full items-center gap-3 rounded-xl px-3 font-semibold active:bg-sidebar-border"
                >
                  {dark ? <Sun className="size-5" /> : <Moon className="size-5" />}{' '}
                  {dark ? 'Tema claro' : 'Tema escuro'}
                </button>
                <button
                  onClick={signOut}
                  className="flex h-12 w-full items-center gap-3 rounded-xl px-3 font-semibold text-sidebar-muted active:bg-sidebar-border"
                >
                  Sair
                </button>
              </div>
            </motion.aside>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      <NewOrgSheet />
      <CommandPalette open={cmd} onOpenChange={setCmd} />
    </div>
  )
}
