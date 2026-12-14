/**
 * Regra dos 30 segundos — gera a paleta a partir de UMA matiz (HSB).
 *  - principal: matiz H, S100, B70
 *  - destaque:  H − 137,5° (ângulo áureo), S100, B95
 *  - claro:     matiz H, S38, B81
 *  - escuro:    matiz H, S100, B ≈ 27 (70 × 0,382)
 * Trocar a cor principal = chamar applyPalette(novaMatiz).
 */

export type Scale = Record<50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 | 950, string>
export interface Palette {
  hue: number
  primary: string
  accent: string
  light: string
  dark: string
  scales: { primary: Scale; accent: Scale; light: Scale; dark: Scale }
}

const mod = (n: number, m: number) => ((n % m) + m) % m
const toHex2 = (x: number) =>
  Math.round(x * 255)
    .toString(16)
    .padStart(2, '0')

/** HSB (h 0-360, s/b 0-100) → hex */
export function hsbToHex(h: number, s: number, b: number): string {
  const S = s / 100
  const V = b / 100
  const f = (n: number) => {
    const k = mod(n + h / 60, 6)
    return V - V * S * Math.max(0, Math.min(k, 4 - k, 1))
  }
  return `#${toHex2(f(5))}${toHex2(f(3))}${toHex2(f(1))}`.toUpperCase()
}

export function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/** Luminância relativa WCAG */
export function luminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

export function contrast(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

/** Melhor cor de texto (escuro/branco) sobre um fundo. */
export function readableOn(bg: string, dark = '#00134A', light = '#FFFFFF'): string {
  return contrast(bg, dark) >= contrast(bg, light) ? dark : light
}

function hexToHsl(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const l = (max + min) / 2
  const d = max - min
  if (d === 0) return [0, 0, l * 100]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = max === r ? mod((g - b) / d, 6) : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s * 100, l * 100]
}

function hslToHex(h: number, s: number, l: number): string {
  const S = s / 100
  const L = l / 100
  const a = S * Math.min(L, 1 - L)
  const f = (n: number) => {
    const k = mod(n + h / 30, 12)
    return L - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
  }
  return `#${toHex2(f(0))}${toHex2(f(8))}${toHex2(f(4))}`.toUpperCase()
}

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950] as const
const LIGHTNESS: Record<number, number> = {
  50: 96,
  100: 92,
  200: 84,
  300: 73,
  400: 62,
  500: 50,
  600: 41,
  700: 33,
  800: 25,
  900: 17,
  950: 10,
}

/** Escala 50–950 mantendo a matiz da cor-base; a base fica ancorada no passo de luminosidade mais próximo. */
export function buildScale(base: string): Scale {
  const [h, s, l] = hexToHsl(base)
  const scale: Record<number, string> = {}
  for (const step of STEPS) {
    const sat = step <= 100 ? Math.min(s, 90) : step >= 900 ? Math.min(s, 85) : s
    scale[step] = hslToHex(h, sat, LIGHTNESS[step])
  }
  const nearest = STEPS.reduce((p, c) => (Math.abs(LIGHTNESS[c] - l) < Math.abs(LIGHTNESS[p] - l) ? c : p))
  scale[nearest] = base
  return scale as Scale
}

export function generatePalette(hue = 220): Palette {
  const h = mod(hue, 360)
  const primary = hsbToHex(h, 100, 70)
  const accent = hsbToHex(mod(h - 137.5, 360), 100, 95)
  const light = hsbToHex(h, 38, 81)
  const dark = hsbToHex(h, 100, 70 * 0.382) // B ≈ 26,7 (≈ #00134A–#001745)
  return {
    hue: h,
    primary,
    accent,
    light,
    dark,
    scales: {
      primary: buildScale(primary),
      accent: buildScale(accent),
      light: buildScale(light),
      dark: buildScale(dark),
    },
  }
}

/** Tokens semânticos por tema, derivados da paleta. Tudo em hex → CSS vars. */
export function semanticTokens(p: Palette, mode: 'light' | 'dark'): Record<string, string> {
  const { primary, light, dark } = p.scales
  const white = '#FFFFFF'
  if (mode === 'light') {
    return {
      background: hslToHex(p.hue, 30, 97.5),
      foreground: dark[950],
      card: white,
      'card-foreground': dark[950],
      muted: light[50],
      'muted-foreground': hslToHex(p.hue, 30, 35), // azul acinzentado: legível (AA) e menos saturado que a escala
      border: light[200],
      input: light[300],
      primary: p.primary,
      'primary-foreground': white,
      accent: p.accent,
      'accent-foreground': dark[950],
      ring: primary[500],
      sidebar: p.dark,
      'sidebar-foreground': light[100],
      'sidebar-muted': light[400],
      'sidebar-border': dark[800],
      success: '#0E7A3E',
      'success-soft': '#DDF5E6',
      warning: '#8A5200',
      'warning-soft': '#FFF0D1',
      destructive: '#B3261E',
      'destructive-soft': '#FCE4E2',
      info: primary[700],
      'info-soft': primary[100],
      overlay: 'rgba(0, 19, 74, 0.45)',
    }
  }
  return {
    background: dark[950],
    foreground: light[50],
    card: dark[900],
    'card-foreground': light[50],
    muted: dark[800],
    'muted-foreground': light[300],
    border: dark[700],
    input: dark[700],
    primary: p.accent, // no escuro o CTA é o limão (AA com texto escuro)
    'primary-foreground': dark[950],
    accent: p.accent,
    'accent-foreground': dark[950],
    ring: p.accent,
    sidebar: dark[900],
    'sidebar-foreground': light[100],
    'sidebar-muted': light[400],
    'sidebar-border': dark[700],
    success: '#4ADE80',
    'success-soft': '#0B2E1C',
    warning: '#FBBF24',
    'warning-soft': '#3A2A05',
    destructive: '#FF8A80',
    'destructive-soft': '#3F1311',
    info: primary[300],
    'info-soft': dark[800],
    overlay: 'rgba(0, 5, 20, 0.65)',
  }
}

export function applyPalette(
  hue: number,
  mode: 'light' | 'dark',
  root: HTMLElement = document.documentElement,
) {
  const p = generatePalette(hue)
  const vars: Record<string, string> = {
    '--brand-primary': p.primary,
    '--brand-accent': p.accent,
    '--brand-light': p.light,
    '--brand-dark': p.dark,
  }
  for (const [name, scale] of Object.entries(p.scales)) {
    for (const [step, hex] of Object.entries(scale)) vars[`--${name}-${step}`] = hex
  }
  for (const [k, v] of Object.entries(semanticTokens(p, mode))) vars[`--${k}`] = v
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v)
  root.classList.toggle('dark', mode === 'dark')
  root.style.colorScheme = mode
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', mode === 'dark' ? p.scales.dark[950] : p.primary)
}
