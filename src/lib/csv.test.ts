import { parseCsv, toCsv } from './csv'

describe('csv', () => {
  it('lê aspas, separador ; e quebras dentro de campo', () => {
    const rows = parseCsv('nome;preco\r\n"Café; torrado";30,5\n"Linha\ncom quebra";1\n')
    expect(rows).toEqual([
      ['nome', 'preco'],
      ['Café; torrado', '30,5'],
      ['Linha\ncom quebra', '1'],
    ])
  })
  it('exporta com BOM, escapa aspas e neutraliza fórmulas', () => {
    const out = toCsv(
      ['a', 'b'],
      [
        ['x"y', '=HYPERLINK("http://x")'],
        [-5, 'ok'],
      ],
    )
    expect(out.startsWith('﻿')).toBe(true)
    expect(out).toContain('"x""y"')
    expect(out).toContain(`'=HYPERLINK`)
    expect(out).toContain('-5;ok')
  })
})
