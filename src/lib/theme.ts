import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { applyPalette } from './palette'

export type ThemeMode = 'light' | 'dark' | 'system'

interface UiState {
  mode: ThemeMode
  hue: number
  sidebarCollapsed: boolean
  setMode: (m: ThemeMode) => void
  setHue: (h: number) => void
  toggleSidebar: () => void
}

export const useUi = create<UiState>()(
  persist(
    (set) => ({
      mode: 'system',
      hue: 220,
      sidebarCollapsed: false,
      setMode: (mode) => set({ mode }),
      setHue: (hue) => set({ hue }),
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    { name: 'estoq-ui' },
  ),
)

export const resolveMode = (m: ThemeMode): 'light' | 'dark' =>
  m === 'system' ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light') : m

/** Aplica a paleta agora e a cada mudança de tema/matiz/preferência do SO. */
export function initTheme() {
  const run = () => {
    const { mode, hue } = useUi.getState()
    applyPalette(hue, resolveMode(mode))
  }
  run()
  useUi.subscribe(run)
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', run)
}
