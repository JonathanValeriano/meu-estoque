import { contrast, generatePalette, hexToRgb, readableOn, semanticTokens } from './palette'

/** As cores do briefing são aproximadas (≈): aceita até 14 níveis por canal. */
const near = (a: string, b: string, tol = 14) =>
  hexToRgb(a).every((v, i) => Math.abs(v - hexToRgb(b)[i]) <= tol)

describe('generatePalette (regra dos 30 segundos)', () => {
  const p = generatePalette(220)
  it('reproduz as cores de referência', () => {
    expect(near(p.primary, '#0B3AB3')).toBe(true)
    expect(near(p.accent, '#9BF300')).toBe(true)
    expect(near(p.light, '#8399CF')).toBe(true)
    expect(near(p.dark, '#00134A')).toBe(true)
  })
  it('recalcula tudo a partir de outra matiz', () => {
    const g = generatePalette(140)
    expect(g.primary).not.toBe(p.primary)
    expect(g.accent).not.toBe(p.accent)
  })
})

describe('contraste AA', () => {
  const p = generatePalette(220)
  it('limão sobre escuro passa; limão sobre branco falha (usa texto escuro)', () => {
    expect(contrast(p.accent, p.dark)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(p.accent, '#FFFFFF')).toBeLessThan(4.5)
    expect(readableOn(p.accent)).toBe('#00134A')
  })
  for (const mode of ['light', 'dark'] as const) {
    it(`pares texto/fundo do tema ${mode} >= 4.5`, () => {
      const t = semanticTokens(p, mode)
      const pairs: [string, string][] = [
        ['foreground', 'background'],
        ['card-foreground', 'card'],
        ['muted-foreground', 'muted'],
        ['muted-foreground', 'background'],
        ['primary-foreground', 'primary'],
        ['accent-foreground', 'accent'],
        ['sidebar-foreground', 'sidebar'],
        ['sidebar-muted', 'sidebar'],
        ['success', 'success-soft'],
        ['warning', 'warning-soft'],
        ['destructive', 'destructive-soft'],
        ['info', 'info-soft'],
        ['success', 'card'],
        ['destructive', 'card'],
      ]
      for (const [fg, bg] of pairs) {
        expect(contrast(t[fg], t[bg]), `${fg} sobre ${bg}`).toBeGreaterThanOrEqual(4.5)
      }
    })
  }
})
