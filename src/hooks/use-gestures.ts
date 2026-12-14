import { useEffect } from 'react'
import { useMotionValue, type MotionValue } from 'framer-motion'

const inHorizontalScroller = (el: EventTarget | null) => {
  let n = el as HTMLElement | null
  while (n && n !== document.body) {
    if (n.dataset?.noSwipe !== undefined) return true
    if (n.scrollWidth > n.clientWidth + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(n.tagName)) return true
    n = n.parentElement
  }
  return false
}

/**
 * Gestos horizontais globais (touch):
 *  - deslizar no conteúdo troca de aba (progress acompanha o dedo, de −1 a 1)
 *  - deslizar a partir da borda esquerda volta para a tela anterior
 */
export function useSwipeGestures(opts: {
  enabled: boolean
  onPrev?: () => void
  onNext?: () => void
  onBack?: () => void
}): MotionValue<number> {
  const progress = useMotionValue(0)
  const { enabled, onPrev, onNext, onBack } = opts
  useEffect(() => {
    if (!enabled && !onBack) return
    let sx = 0,
      sy = 0,
      edge = false,
      active = false,
      locked: 'x' | 'y' | null = null
    const start = (e: TouchEvent) => {
      if (e.touches.length !== 1 || document.querySelector('[role="dialog"]')) return
      const t = e.touches[0]
      sx = t.clientX
      sy = t.clientY
      edge = sx < 22
      active = (edge && !!onBack) || (enabled && !inHorizontalScroller(e.target))
      locked = null
    }
    const move = (e: TouchEvent) => {
      if (!active) return
      const t = e.touches[0]
      const dx = t.clientX - sx,
        dy = t.clientY - sy
      if (!locked && Math.hypot(dx, dy) > 10) locked = Math.abs(dx) > Math.abs(dy) * 1.4 ? 'x' : 'y'
      if (locked === 'x' && !edge) progress.set(Math.max(-1, Math.min(1, dx / (window.innerWidth * 0.6))))
    }
    const end = (e: TouchEvent) => {
      if (!active) return
      const dx = e.changedTouches[0].clientX - sx
      if (locked === 'x') {
        if (edge && onBack && dx > 80) onBack()
        else if (enabled && dx < -70) onNext?.()
        else if (enabled && dx > 70) onPrev?.()
      }
      progress.set(0)
      active = false
    }
    document.addEventListener('touchstart', start, { passive: true })
    document.addEventListener('touchmove', move, { passive: true })
    document.addEventListener('touchend', end, { passive: true })
    document.addEventListener('touchcancel', end, { passive: true })
    return () => {
      document.removeEventListener('touchstart', start)
      document.removeEventListener('touchmove', move)
      document.removeEventListener('touchend', end)
      document.removeEventListener('touchcancel', end)
    }
  }, [enabled, onPrev, onNext, onBack, progress])
  return progress
}

/** Long-press (≈450 ms). Retorna handlers de ponteiro; o click seguinte ao long-press é suprimido. */
export function longPress(onLong: () => void, ms = 450) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let fired = false
  return {
    onPointerDown: () => {
      fired = false
      timer = setTimeout(() => {
        fired = true
        navigator.vibrate?.(12)
        onLong()
      }, ms)
    },
    onPointerUp: () => clearTimeout(timer),
    onPointerLeave: () => clearTimeout(timer),
    onPointerCancel: () => clearTimeout(timer),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
    onClickCapture: (e: React.MouseEvent) => {
      if (fired) {
        e.preventDefault()
        e.stopPropagation()
        fired = false
      }
    },
  }
}

/** Distância entre a base da janela e o teclado virtual (para a busca "colada" no teclado). */
export function useKeyboardOffset() {
  const offset = useMotionValue(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => offset.set(Math.max(0, window.innerHeight - vv.height - vv.offsetTop))
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [offset])
  return offset
}
