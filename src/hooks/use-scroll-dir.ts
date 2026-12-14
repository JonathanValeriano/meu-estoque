import { useEffect, useState } from 'react'

/** true quando o usuário rola para baixo (barra encolhe); volta a false ao subir. */
export function useScrolledDown(threshold = 24) {
  const [down, setDown] = useState(false)
  useEffect(() => {
    let last = window.scrollY
    let ticking = false
    const onScroll = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        const y = window.scrollY
        if (Math.abs(y - last) > 6) {
          setDown(y > last && y > threshold)
          last = y
        }
        if (y <= threshold) setDown(false)
        ticking = false
      })
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [threshold])
  return down
}
