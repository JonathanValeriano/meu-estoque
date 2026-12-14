import { expect, test } from '@playwright/test'

/**
 * Fluxo completo contra um Supabase REAL (projeto de teste):
 * criar produto → entrada de estoque → criar pedido → confirmar → saldo atualizado.
 *
 * Requer um usuário admin/dono já cadastrado (com organização) e o .env preenchido:
 *   E2E_EMAIL=... E2E_PASSWORD=... npm run test:e2e
 * Sem E2E_EMAIL o projeto "e2e" nem é carregado (o smoke visual roda sempre).
 */
test.use({ viewport: { width: 1440, height: 900 } })

test('criar produto → entrada → pedido → confirmar → saldo atualizado', async ({ page }) => {
  const email = process.env.E2E_EMAIL!
  const password = process.env.E2E_PASSWORD!
  const stamp = Date.now().toString(36)
  const name = `Produto E2E ${stamp}`

  // login
  await page.goto('/entrar')
  await page.getByLabel('E-mail').fill(email)
  await page.getByLabel('Senha').fill(password)
  await page.getByRole('button', { name: 'Entrar', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Início' })).toBeVisible()

  // 1) criar produto
  await page.goto('/estoque')
  await page.getByRole('button', { name: 'Novo produto' }).first().click()
  await page.getByLabel('Nome', { exact: true }).fill(name)
  await page.getByLabel('SKU').fill(`E2E-${stamp}`)
  await page.getByLabel('Preço de venda (R$)').fill('10')
  await page.getByRole('button', { name: 'Salvar produto' }).click()
  await expect(page.getByText('Produto salvo')).toBeVisible()

  // 2) entrada de estoque (5 un) com motivo
  await page
    .getByPlaceholder(/Buscar nome, SKU/)
    .first()
    .fill(name)
  await page.getByRole('button', { name: `Movimentar ${name}` }).click()
  await page.getByLabel('Quantidade').fill('5')
  await page.getByLabel('Motivo').fill('Compra E2E')
  await page.getByRole('button', { name: 'Registrar' }).click()
  await expect(page.getByText('Movimentação registrada')).toBeVisible()
  await expect(page.getByRole('row', { name: new RegExp(name) })).toContainText('5 un')

  // 3) pedido com 2 unidades e confirmação
  await page.goto('/pedidos/novo')
  await page.getByLabel('Buscar produto').fill(name)
  await page.getByRole('option', { name: new RegExp(name) }).click()
  await page.getByLabel('Qtd').fill('2')
  await page.getByRole('button', { name: 'Salvar e confirmar' }).click()
  await expect(page.getByText('Pedido confirmado e estoque baixado')).toBeVisible()
  await expect(page).toHaveURL(/\/pedidos\/[0-9a-f-]{36}$/)
  await expect(page.getByText('Confirmado').first()).toBeVisible()

  // 4) saldo = 5 − 2 = 3
  await page.goto('/estoque')
  await page
    .getByPlaceholder(/Buscar nome, SKU/)
    .first()
    .fill(name)
  await expect(page.getByRole('row', { name: new RegExp(name) })).toContainText('3 un')

  // 5) cancelar estorna: volta a 5
  await page
    .getByRole('link', { name: /Pedidos/ })
    .first()
    .click()
  await page.getByRole('row').nth(1).click()
  await page.getByRole('button', { name: 'Cancelar pedido' }).first().click()
  await page.getByRole('button', { name: 'Cancelar pedido' }).last().click()
  await page.goto('/estoque')
  await page
    .getByPlaceholder(/Buscar nome, SKU/)
    .first()
    .fill(name)
  await expect(page.getByRole('row', { name: new RegExp(name) })).toContainText('5 un')
})
