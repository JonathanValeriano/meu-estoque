import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Menu } from 'lucide-react'
import { useDrawer } from '@/lib/drawer'
import { SyncIndicator } from './SyncIndicator'
import { AnimatePresence, motion } from 'framer-motion'
import { cn } from '@/lib/utils'

/**
 * Título grande que encolhe no scroll: no mobile vira um título compacto fixo no topo;
 * no desktop é um cabeçalho de página comum.
 */
export function PageHeader({
  title,
  subtitle,
  back,
  actions,
  className,
}: {
  title: string
  subtitle?: string
  back?: boolean
  actions?: React.ReactNode
  className?: string
}) {
  const nav = useNavigate()
  const openDrawer = useDrawer((d) => d.set)
  const ref = useRef<HTMLDivElement>(null)
  const [collapsed, setCollapsed] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const io = new IntersectionObserver(([e]) => setCollapsed(!e.isIntersecting), {
      rootMargin: '-56px 0px 0px 0px',
    })
    io.observe(el)
    return () => io.disconnect()
  }, [])
  useEffect(() => {
    document.title = `${title} · Estoq`
  }, [title])

  return (
    <>
      {/* barra compacta (mobile) */}
      <div
        data-no-print
        className="glass fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-2 border-b px-3 pt-[var(--safe-top)] lg:hidden"
        style={{ height: 'calc(3.5rem + var(--safe-top))' }}
      >
        {back ? (
          <button
            onClick={() => nav(-1)}
            aria-label="Voltar"
            className="grid size-11 place-items-center rounded-full active:bg-muted"
          >
            <ChevronLeft className="size-6" />
          </button>
        ) : (
          <button
            onClick={() => openDrawer(true)}
            aria-label="Abrir menu"
            className="grid size-11 place-items-center rounded-full active:bg-muted"
          >
            <Menu className="size-6" />
          </button>
        )}
        <AnimatePresence>
          {collapsed && (
            <motion.h2
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.16 }}
              className="flex-1 truncate text-base font-bold"
            >
              {title}
            </motion.h2>
          )}
        </AnimatePresence>
        <div className="ml-auto flex items-center gap-1">
          {collapsed && actions}
          <SyncIndicator />
        </div>
      </div>
      <div className="h-[calc(3.5rem+var(--safe-top))] lg:hidden" aria-hidden />

      <div ref={ref} className={cn('mb-5 flex items-end justify-between gap-3', className)}>
        <div className="min-w-0">
          {back && (
            <button
              onClick={() => nav(-1)}
              className="no-print mb-1 hidden items-center gap-1 text-sm font-semibold text-muted-foreground hover:text-foreground lg:inline-flex"
            >
              <ChevronLeft className="size-4" /> Voltar
            </button>
          )}
          <h1 className="text-[2rem] font-extrabold leading-tight tracking-tight lg:text-3xl">{title}</h1>
          {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="no-print hidden shrink-0 items-center gap-2 sm:flex">{actions}</div>
      </div>
    </>
  )
}
