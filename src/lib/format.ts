const cache = new Map<string, Intl.NumberFormat>()

export function formatMoney(value: number | null | undefined, currency = 'BRL'): string {
  let f = cache.get(currency)
  if (!f) {
    f = new Intl.NumberFormat('pt-BR', { style: 'currency', currency })
    cache.set(currency, f)
  }
  return f.format(value ?? 0)
}

export const formatNumber = (v: number | null | undefined, digits = 0) =>
  new Intl.NumberFormat('pt-BR', { maximumFractionDigits: digits }).format(v ?? 0)

export const formatPercent = (v: number) =>
  new Intl.NumberFormat('pt-BR', {
    style: 'percent',
    maximumFractionDigits: 1,
    signDisplay: 'exceptZero',
  }).format(v)

const toDate = (d: string | Date) =>
  typeof d === 'string' && d.length === 10 ? new Date(`${d}T12:00:00`) : new Date(d)

export const formatDate = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat('pt-BR').format(toDate(d)) : '—'

export const formatDateTime = (d: string | Date | null | undefined) =>
  d ? new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(toDate(d)) : '—'

export const formatShortDay = (d: string | Date) =>
  new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(toDate(d)).replace('.', '')

export const formatRelative = (d: string | Date) => {
  const diff = (toDate(d).getTime() - Date.now()) / 1000
  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })
  const abs = Math.abs(diff)
  if (abs < 60) return rtf.format(Math.round(diff), 'second')
  if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute')
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour')
  return rtf.format(Math.round(diff / 86400), 'day')
}

/** yyyy-mm-dd no fuso local */
export const isoDay = (d: Date = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export const addDays = (d: Date, n: number) => {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

/** "1.234,56" / "12,5" / "12.5" → número */
export function parseDecimal(input: string | number): number {
  if (typeof input === 'number') return input
  const s = input.trim().replace(/[^\d,.-]/g, '')
  if (!s) return NaN
  const normalized = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s
  return Number(normalized)
}

/** Valor em reais sem centavos (KPIs compactos). */
export const formatMoneyRound = (value: number | null | undefined, currency = 'BRL') =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency, maximumFractionDigits: 0 }).format(value ?? 0)
