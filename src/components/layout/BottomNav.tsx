import { useState } from 'react'
import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import {
  AnimatePresence,
  LayoutGroup,
  motion,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from 'framer-motion'
import { cn } from '@/lib/utils'
import { longPress } from '@/hooks/use-gestures'
import { MORE, SECONDARY, TABS, tabIndexFor, type NavItem } from './nav'

/**
 * Pílula flutuante: translúcida, encolhe ao rolar (some o rótulo), cresce em menu ao tocar "Mais",
 * indicador acompanha o gesto de swipe, ícone anima ao ativar, long-press abre atalhos.
 */
export function BottomNav({ compact, swipe }: { compact: boolean; swipe: MotionValue<number> }) {
  const { pathname } = useLocation()
  const nav = useNavigate()
  const reduce = useReducedMotion()
  const [open, setOpen] = useState(false)
  const [quick, setQuick] = useState<NavItem | null>(null)
  const active = tabIndexFor(pathname)
  const items = [...TABS, MORE]
  const activeIdx = open || active < 0 ? 4 : active
  const shift = useTransform(swipe, (v) => -v * 56) // indicador segue o dedo

  return (
    <>
      <AnimatePresence>
        {(open || quick) && (
          <motion.button
            aria-label="Fechar menu"
            className="fixed inset-0 z-40 bg-overlay/60 backdrop-blur-[1px] lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              setOpen(false)
              setQuick(null)
            }}
          />
        )}
      </AnimatePresence>

      <nav
        aria-label="Navegação principal"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex justify-center px-4 pb-[calc(0.75rem+var(--safe-bottom))] lg:hidden"
      >
        <LayoutGroup>
          <motion.div
            layout
            transition={reduce ? { duration: 0 } : { type: 'spring', damping: 30, stiffness: 420 }}
            style={{ borderRadius: open ? 28 : 9999 }}
            className="glass pointer-events-auto relative w-full max-w-md overflow-visible border shadow-float"
          >
            <AnimatePresence initial={false}>
              {open && (
                <motion.div
                  key="menu"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <ul className="grid grid-cols-3 gap-2 p-3 pb-1">
                    {SECONDARY.map((s) => (
                      <li key={s.to}>
                        <button
                          onClick={() => {
                            setOpen(false)
                            nav(s.to)
                          }}
                          className="flex min-h-[72px] w-full flex-col items-center justify-center gap-1.5 rounded-2xl bg-muted/70 px-1 text-xs font-semibold active:scale-95"
                        >
                          <s.icon className="size-5 text-primary dark:text-accent" aria-hidden />
                          {s.label}
                        </button>
                      </li>
                    ))}
                  </ul>
                </motion.div>
              )}
            </AnimatePresence>

            <ul className="relative flex items-stretch justify-between p-1.5">
              {items.map((it, i) => {
                const isActive = i === activeIdx
                const lp = it === MORE ? {} : longPress(() => it.quick && setQuick(it))
                const Icon = it.icon
                const inner = (
                  <>
                    {isActive && (
                      <motion.span
                        layoutId="tab-pill"
                        style={{ x: shift }}
                        className="absolute inset-0 rounded-full bg-primary dark:bg-accent"
                        transition={{ type: 'spring', damping: 28, stiffness: 400 }}
                      />
                    )}
                    <motion.span
                      key={isActive ? 'on' : 'off'}
                      animate={isActive && !reduce ? { scale: [0.7, 1.25, 1], rotate: [0, -10, 0] } : {}}
                      transition={{ duration: 0.35 }}
                      className="relative z-10"
                    >
                      <Icon className="size-[22px]" strokeWidth={isActive ? 2.4 : 2} aria-hidden />
                    </motion.span>
                    <motion.span
                      className="relative z-10 overflow-hidden text-[11px] font-semibold leading-none"
                      animate={{
                        height: compact && !open ? 0 : 12,
                        opacity: compact && !open ? 0 : 1,
                        marginTop: compact && !open ? 0 : 4,
                      }}
                      transition={{ duration: 0.18 }}
                    >
                      {it.label}
                    </motion.span>
                  </>
                )
                const cls = cn(
                  'relative flex flex-1 select-none flex-col items-center justify-center rounded-full px-1 transition-[height] duration-200',
                  compact && !open ? 'h-11' : 'h-[54px]',
                  isActive ? 'text-primary-foreground' : 'text-muted-foreground',
                )
                return (
                  <li key={it.to} className="relative flex flex-1">
                    {it === MORE ? (
                      <button
                        className={cls}
                        aria-expanded={open}
                        aria-label="Mais opções"
                        onClick={() => {
                          setQuick(null)
                          setOpen((o) => !o)
                        }}
                      >
                        {inner}
                      </button>
                    ) : (
                      <NavLink
                        to={it.to}
                        end={it.to === '/'}
                        className={cls}
                        aria-current={isActive ? 'page' : undefined}
                        onClick={() => setOpen(false)}
                        {...lp}
                      >
                        {inner}
                      </NavLink>
                    )}
                    <AnimatePresence>
                      {quick === it && (
                        <motion.ul
                          initial={{ opacity: 0, y: 8, scale: 0.92 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 8, scale: 0.92 }}
                          className="glass absolute bottom-[calc(100%+12px)] left-1/2 z-50 w-52 -translate-x-1/2 overflow-hidden rounded-2xl border p-1.5 shadow-float"
                          role="menu"
                        >
                          {it.quick?.map((q) => (
                            <li key={q.to} role="none">
                              <button
                                role="menuitem"
                                className="flex min-h-11 w-full items-center rounded-xl px-3 text-left text-sm font-semibold active:bg-muted"
                                onClick={() => {
                                  setQuick(null)
                                  nav(q.to)
                                }}
                              >
                                {q.label}
                              </button>
                            </li>
                          ))}
                        </motion.ul>
                      )}
                    </AnimatePresence>
                  </li>
                )
              })}
            </ul>
          </motion.div>
        </LayoutGroup>
      </nav>
    </>
  )
}
