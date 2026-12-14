import { expect, test } from '@playwright/test'
import { mockSupabase } from './mock-supabase'

const WIDTHS = [360, 390, 768, 1024, 1440]
const ROUTES = [
  ['inicio', '/'],
  ['pedidos', '/pedidos'],
  ['pedido-novo', '/pedidos/novo'],
  ['pedido-detalhe', '/pedidos/o2'],
  ['estoque', '/estoque'],
  ['clientes', '/clientes'],
  ['relatorios', '/relatorios'],
  ['configuracoes', '/configuracoes'],
] as const

for (const w of WIDTHS) {
  test.describe(`largura ${w}px`, () => {
    test.use({ viewport: { width: w, height: w < 768 ? 800 : 900 }, hasTouch: w < 768 })
    for (const [name, path] of ROUTES) {
      test(`${name} sem scroll horizontal`, async ({ page }) => {
        await mockSupabase(page)
        await page.goto(path)
        await page.waitForLoadState('networkidle')
        await expect(page.locator('h1').first()).toBeVisible()
        await page.waitForTimeout(1800) // deixa as animações dos gráficos terminarem
        await page.screenshot({ path: `test-results/shots/${name}-${w}.png`, fullPage: false })
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
        expect(overflow, 'scroll horizontal indesejado').toBeLessThanOrEqual(0)
      })
    }
  })
}

test.describe('navegação mobile', () => {
  test.use({ viewport: { width: 390, height: 800 }, hasTouch: true })
  test('pílula, menu "Mais" expande e aba ativa muda', async ({ page }) => {
    await mockSupabase(page)
    await page.goto('/')
    const nav = page.getByRole('navigation', { name: 'Navegação principal' })
    await expect(nav.getByRole('link', { name: 'Início' })).toHaveAttribute('aria-current', 'page')
    await nav.getByRole('link', { name: 'Pedidos' }).click()
    await expect(page).toHaveURL(/\/pedidos$/)
    await nav.getByRole('button', { name: 'Mais opções' }).click()
    await expect(nav.getByRole('button', { name: 'Relatórios' })).toBeVisible()
    await page.waitForTimeout(700)
    await page.screenshot({ path: 'test-results/shots/pilula-expandida-390.png' })
  })
})

test('desktop: Ctrl+K abre a busca global', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await mockSupabase(page)
  await page.goto('/')
  await expect(page.locator('h1').first()).toBeVisible()
  await page.keyboard.press('Control+k')
  await expect(page.getByRole('dialog')).toBeVisible()
  await expect(page.getByPlaceholder(/Buscar produto/)).toBeFocused()
})

test('login: tela de entrar aparece sem sessão', async ({ page }) => {
  await page.route('**/auth/v1/**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  )
  await page.goto('/')
  await expect(page).toHaveURL(/\/entrar/)
  await expect(page.getByRole('button', { name: 'Entrar com Google' })).toBeVisible()
})
