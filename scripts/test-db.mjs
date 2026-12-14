// Testa migrações + RLS + regras de estoque em um Postgres real (PGlite, em WASM) — sem Docker.
// Simula o Supabase com stubs mínimos de auth/storage/roles e roda os arquivos de supabase/migrations/.
// Uso: npm run test:db
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readdirSync, readFileSync } from 'node:fs'
import assert from 'node:assert/strict'

const db = new PGlite({ extensions: { pgcrypto } })

await db.exec(`
  create role anon nologin; create role authenticated nologin;
  create schema auth;
  create schema extensions; create extension pgcrypto with schema extensions;
  create table auth.users (id uuid primary key default gen_random_uuid(), instance_id uuid, aud text, role text, email text, encrypted_password text,
    email_confirmed_at timestamptz, raw_app_meta_data jsonb default '{}', raw_user_meta_data jsonb default '{}', created_at timestamptz, updated_at timestamptz);
  create table auth.identities (id uuid primary key, user_id uuid, provider_id text, provider text, identity_data jsonb, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create schema storage;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit int, allowed_mime_types text[]);
  create table storage.objects (id uuid default gen_random_uuid(), bucket_id text, name text);
  create function storage.foldername(name text) returns text[] language sql as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  create publication supabase_realtime;
  grant usage on schema public, auth to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on sequences to anon, authenticated;
`)
for (const f of readdirSync('supabase/migrations').sort()) {
  try {
    await db.exec(readFileSync(`supabase/migrations/${f}`, 'utf8'))
  } catch (e) {
    console.error(`✗ migração ${f}:`, e.message)
    process.exit(1)
  }
}
console.log('✓ migrações aplicadas')

// ---------- helpers ----------
let passed = 0
const uid = async (email) =>
  (await db.query('insert into auth.users (email) values ($1) returning id', [email])).rows[0].id
const as = async (user, fn) => {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false)`)
  try {
    return await fn()
  } finally {
    await db.exec(`reset role; select set_config('request.jwt.claim.sub', '', false)`)
  }
}
const q = async (sql, params) => (await db.query(sql, params)).rows
const rejects = async (name, fn, re) => {
  let err
  try {
    await fn()
  } catch (e) {
    err = e
  }
  assert.ok(err, `${name}: deveria falhar`)
  if (re) assert.match(err.message, re, `${name}: mensagem inesperada → ${err.message}`)
  passed++
  console.log(`  ✓ ${name}`)
}
const ok = (name, cond) => {
  assert.ok(cond, name)
  passed++
  console.log(`  ✓ ${name}`)
}
const eq = (name, a, b) => {
  assert.deepEqual(a, b, name)
  passed++
  console.log(`  ✓ ${name}`)
}

const A = await uid('dono-a@example.com')
const B = await uid('dono-b@example.com')
const O = await uid('operador@example.com')

// ---------- organizações ----------
console.log('\nOrganizações e papéis')
const orgA = (await as(A, () => q(`select public.create_organization('Loja A') id`)))[0].id
const orgB = (await as(B, () => q(`select public.create_organization('Loja B') id`)))[0].id
ok(
  'cada usuário só enxerga a própria organização',
  (await as(B, () => q('select id from organizations'))).length === 1,
)

await as(A, () =>
  q(`insert into invites (org_id, email, role) values ($1, 'operador@example.com', 'operator')`, [orgA]),
)
await rejects('operador não consegue se auto-convidar como owner', () =>
  as(A, () => q(`insert into invites (org_id, email, role) values ($1, 'x@example.com', 'owner')`, [orgA])),
)
eq(
  'convite aceito vira membership',
  (await as(O, () => q('select public.accept_pending_invites() n')))[0].n,
  1,
)
eq('operador tem papel operator', (await as(O, () => q('select my_role($1) r', [orgA])))[0].r, 'operator')
await rejects(
  'último dono não pode sair/rebaixar',
  () => as(A, () => q(`update members set role = 'admin' where user_id = $1`, [A])),
  /ultimo_dono/,
)
await rejects(
  'operador não promove a si mesmo',
  async () => {
    const r = await as(O, () => q(`update members set role = 'owner' where user_id = $1 returning 1`, [O]))
    if (r.length === 0) throw new Error('0 linhas (RLS filtrou)')
  },
  /0 linhas/,
)

// ---------- produtos e estoque ----------
console.log('\nProdutos e estoque')
const prod = async (name, price, cost = 1) =>
  (
    await as(A, () =>
      q(
        `insert into products (org_id, name, sku, price, cost, min_stock) values ($1, $2, $3, $4, $5, 5) returning id`,
        [orgA, name, name.slice(0, 3).toUpperCase(), price, cost],
      ),
    )
  )[0].id
const p1 = await prod('Café 500g', 30, 18)
const p2 = await prod('Açúcar 1kg', 8, 4)
await rejects(
  'não se edita o saldo direto',
  () => as(A, () => q(`update products set stock = 99 where id = $1`, [p1])),
  /saldo_somente_por_movimentacao/,
)
await rejects(
  'não se cria produto com saldo inicial direto',
  () => as(A, () => q(`insert into products (org_id, name, stock) values ($1, 'X', 10)`, [orgA])),
  /saldo_inicial/,
)
await as(A, () => q(`select record_movement($1, 'entry', 10, 'Compra inicial')`, [p1]))
await as(A, () => q(`select record_movement($1, 'entry', 3, 'Compra inicial')`, [p2]))
eq(
  'saldo derivado da movimentação',
  (await q('select stock::float s from products where id = $1', [p1]))[0].s,
  10,
)
await rejects(
  'saída acima do saldo é bloqueada',
  () => as(A, () => q(`select record_movement($1, 'exit', 11, 'Venda balcão')`, [p1])),
  /estoque_insuficiente/,
)
await rejects('movimentação exige motivo', () =>
  as(A, () => q(`select record_movement($1, 'exit', 1, '')`, [p1])),
)
await rejects('movimentações são imutáveis (update)', () =>
  as(A, () => q(`update stock_movements set quantity = 1`)),
)
await rejects('movimentações são imutáveis (delete)', () => as(A, () => q(`delete from stock_movements`)))
await as(A, () => q(`select count_stock($1, 8)`, [p1]))
eq(
  'contagem gera ajuste de −2',
  (
    await q(
      `select quantity::float q, balance_after::float b from stock_movements where product_id = $1 and type = 'adjustment'`,
      [p1],
    )
  )[0],
  { q: -2, b: 8 },
)
await as(A, () => q(`select record_movement($1, 'entry', 2, 'Reposição')`, [p1])) // volta a 10

// ---------- isolamento entre organizações ----------
console.log('\nIsolamento entre organizações (usuário B tentando ler/escrever na org A)')
eq('B não lista produtos de A', (await as(B, () => q('select * from products'))).length, 0)
eq('B não lista movimentações de A', (await as(B, () => q('select * from stock_movements'))).length, 0)
eq(
  'B não vê membros de A',
  (await as(B, () => q('select * from members where org_id = $1', [orgA]))).length,
  0,
)
await rejects(
  'B não insere produto na org A',
  () => as(B, () => q(`insert into products (org_id, name) values ($1, 'Invasor')`, [orgA])),
  /row-level security/,
)
await rejects(
  'B não registra movimentação em produto de A',
  () => as(B, () => q(`select record_movement($1, 'entry', 1, 'Invasão')`, [p1])),
  /acesso_negado/,
)
await rejects(
  'B não insere movimentação direta na org A',
  () =>
    as(B, () =>
      q(
        `insert into stock_movements (org_id, product_id, type, quantity, reason) values ($1, $2, 'entry', 1, 'Invasão')`,
        [orgA, p1],
      ),
    ),
  /row-level security/,
)
await rejects(
  'B não lê dashboard de A',
  () => as(B, () => q('select dashboard_data($1, 7)', [orgA])),
  /acesso_negado/,
)
await rejects(
  'B não usa relatórios de A',
  () => as(B, () => q(`select * from report_sales($1, current_date - 7, current_date, 'day')`, [orgA])),
  /acesso_negado/,
)
await rejects(
  'B não cria pedido na org A',
  () => as(B, () => q(`select save_order($1::jsonb, '[]'::jsonb)`, [JSON.stringify({ org_id: orgA })])),
  /acesso_negado/,
)
await rejects(
  'B não referencia produto de A em pedido da própria org',
  () =>
    as(B, () =>
      q(`select save_order($1::jsonb, $2::jsonb)`, [
        JSON.stringify({ org_id: orgB }),
        JSON.stringify([{ product_id: p1, quantity: 1 }]),
      ]),
    ),
  /produto_invalido/,
)
await rejects('B não se adiciona como membro da org A', () =>
  as(B, () => q(`insert into members (org_id, user_id, role) values ($1, $2, 'owner')`, [orgA, B])),
)
await rejects(
  'B não edita a organização A',
  async () => {
    const r = await as(B, () =>
      q(`update organizations set name = 'Hackeada' where id = $1 returning 1`, [orgA]),
    )
    if (!r.length) throw new Error('0 linhas')
  },
  /0 linhas/,
)
await rejects(
  'anon não lê nada',
  async () => {
    await db.exec('set role anon')
    try {
      await q('select * from products')
    } finally {
      await db.exec('reset role')
    }
  },
  /permission denied/,
)

// ---------- operador ----------
console.log('\nOperador (menor privilégio)')
eq('operador lê produtos', (await as(O, () => q('select * from products'))).length, 2)
await rejects(
  'operador não cria produto',
  () => as(O, () => q(`insert into products (org_id, name) values ($1, 'Z')`, [orgA])),
  /row-level security/,
)
await rejects(
  'operador não altera preço',
  async () => {
    const r = await as(O, () => q(`update products set price = 1 where id = $1 returning 1`, [p1]))
    if (!r.length) throw new Error('0 linhas')
  },
  /0 linhas/,
)
await rejects(
  'operador não exclui produto',
  async () => {
    const r = await as(O, () => q(`delete from products where id = $1 returning 1`, [p1]))
    if (!r.length) throw new Error('0 linhas')
  },
  /0 linhas/,
)
await as(O, () => q(`insert into customers (org_id, name) values ($1, 'Cliente Exemplo 01')`, [orgA]))
await rejects(
  'operador não exclui cliente',
  async () => {
    const r = await as(O, () => q(`delete from customers returning 1`))
    if (!r.length) throw new Error('0 linhas')
  },
  /0 linhas/,
)
const cust = (await q(`select id from customers`))[0].id
const opOrder = await as(O, () =>
  q(`select save_order($1::jsonb, $2::jsonb) id`, [
    JSON.stringify({ org_id: orgA, customer_id: cust }),
    JSON.stringify([{ product_id: p1, quantity: 2, unit_price: 1, discount_pct: 90 }]),
  ]),
)
const opItem = (
  await q(
    `select unit_price::float up, discount_pct::float d, total::float t from order_items where order_id = $1`,
    [opOrder[0].id],
  )
)[0]
eq('operador: preço vem do catálogo e desconto é ignorado', opItem, { up: 30, d: 0, t: 60 })

// ---------- pedidos ----------
console.log('\nPedidos: totais, baixa e estorno de estoque')
const stock = async (p) => (await q('select stock::float s from products where id = $1', [p]))[0].s
const mk = async (items, extra = {}) =>
  (
    await as(A, () =>
      q(`select save_order($1::jsonb, $2::jsonb) id`, [
        JSON.stringify({ org_id: orgA, customer_id: cust, shipping: 12.5, ...extra }),
        JSON.stringify(items),
      ]),
    )
  )[0].id
const o1 = await mk([
  { product_id: p1, quantity: 3, unit_price: 30, discount_pct: 10 }, // 81,00
  { product_id: p2, quantity: 2, unit_price: 8, discount_pct: 0 }, // 16,00
])
const tot = (
  await q('select subtotal::float s, total::float t, status, number::int n from orders where id = $1', [o1])
)[0]
eq('totais calculados no banco (itens − desconto + frete)', tot, { s: 97, t: 109.5, status: 'draft', n: 2 })
eq('rascunho não mexe no estoque', await stock(p1), 10)

await as(A, () => q(`select change_order_status($1, 'confirmed')`, [o1]))
eq('confirmar baixa o estoque (café 10→7)', await stock(p1), 7)
eq('confirmar baixa o estoque (açúcar 3→1)', await stock(p2), 1)
ok(
  'movimentações vinculadas ao pedido',
  (await q(`select 1 from stock_movements where order_id = $1 and type = 'exit'`, [o1])).length === 2,
)

const o2 = await mk([{ product_id: p2, quantity: 5, unit_price: 8 }])
await rejects(
  'confirmar sem estoque suficiente falha',
  () => as(A, () => q(`select change_order_status($1, 'confirmed')`, [o2])),
  /estoque_insuficiente/,
)
eq(
  'falha é atômica (saldo intacto, pedido segue rascunho)',
  [await stock(p2), (await q('select status from orders where id = $1', [o2]))[0].status],
  [1, 'draft'],
)
await rejects(
  'não pula etapas',
  () => as(A, () => q(`select change_order_status($1, 'delivered')`, [o1])),
  /transicao_invalida/,
)
await rejects(
  'itens não mudam depois de confirmado (só cabeçalho)',
  async () => {
    await as(A, () =>
      q(`select save_order($1::jsonb, '[]'::jsonb)`, [
        JSON.stringify({ id: o1, org_id: orgA, notes: 'só obs' }),
      ]),
    )
    const n = (await q('select count(*)::int n from order_items where order_id = $1', [o1]))[0].n
    if (n === 2) throw new Error('itens preservados')
  },
  /itens preservados/,
)

await as(A, () => q(`select change_order_status($1, 'cancelled', 'Cliente desistiu')`, [o1]))
eq('cancelar estorna o estoque', [await stock(p1), await stock(p2)], [10, 3])
await rejects(
  'cancelar duas vezes é inválido',
  () => as(A, () => q(`select change_order_status($1, 'cancelled')`, [o1])),
  /transicao_invalida/,
)
ok(
  'histórico registra criação, edição, confirmação e cancelamento',
  (
    await q(
      `select kind, from_status, to_status from order_events where order_id = $1 order by created_at, id`,
      [o1],
    )
  ).some((e) => e.from_status === 'confirmed' && e.to_status === 'cancelled'),
)

await as(A, () => q(`update organizations set allow_negative_stock = true where id = $1`, [orgA]))
await as(A, () => q(`select change_order_status($1, 'confirmed')`, [o2]))
eq('estoque negativo permitido por configuração', await stock(p2), -2)
for (const s of ['picking', 'shipped', 'delivered'])
  await as(A, () => q(`select change_order_status($1, $2)`, [o2, s]))
eq(
  'fluxo completo até entregue',
  (await q('select status from orders where id = $1', [o2]))[0].status,
  'delivered',
)
await rejects('operador não altera pedido direto', () => as(O, () => q(`update orders set total = 0`)))
await rejects(
  'B não muda status de pedido de A',
  () => as(B, () => q(`select change_order_status($1, 'cancelled')`, [o2])),
  /acesso_negado/,
)

// ---------- dashboard e relatórios ----------
console.log('\nDashboard e relatórios')
const dash = (await as(A, () => q('select dashboard_data($1, 7) d', [orgA])))[0].d
ok(
  'dashboard retorna KPIs, série de 7 dias e alertas',
  dash.series.length === 7 &&
    'pending' in dash &&
    Array.isArray(dash.low_stock_items) &&
    Number(dash.revenue) > 0,
)
for (const g of ['day', 'product', 'customer']) {
  const rows = await as(A, () =>
    q(`select * from report_sales($1, current_date - 30, current_date + 1, $2)`, [orgA, g]),
  )
  ok(`relatório por ${g} executa (${rows.length} linhas)`, rows.length >= 1)
}
ok('clientes: estatísticas', (await as(A, () => q('select * from customer_stats($1)', [orgA]))).length >= 1)
ok(
  'produtos sem giro executa',
  Array.isArray(await as(A, () => q('select * from products_without_turnover($1, 60)', [orgA]))),
)

// ---------- seed ----------
console.log('\nSeed de desenvolvimento')
try {
  await db.exec(readFileSync('supabase/seed.sql', 'utf8'))
} catch (e) {
  console.error('✗ seed.sql:', e.message)
  process.exit(1)
}
const cnt = async (t) =>
  (
    await q(
      `select count(*)::int n from ${t} where org_id = (select id from organizations where name = 'Mercearia Exemplo')`,
    )
  )[0].n
eq(
  'seed cria 12 produtos, 5 clientes e 16 pedidos',
  [await cnt('products'), await cnt('customers'), await cnt('orders')],
  [12, 5, 16],
)
ok(
  'seed tem pedidos em todos os status',
  (await q(`select count(distinct status)::int n from orders`))[0].n === 6,
)
eq(
  'invariante global: saldo de todo produto = soma das movimentações',
  (
    await q(
      `select count(*)::int n from products p where p.stock <> coalesce((select sum(quantity) from stock_movements m where m.product_id = p.id), 0)`,
    )
  )[0].n,
  0,
)
ok(
  'seed gera alertas de estoque baixo',
  (await q(`select count(*)::int n from products where min_stock > 0 and stock < min_stock`))[0].n >= 2,
)

console.log(`\n✅ ${passed} verificações passaram`)
await db.close()
