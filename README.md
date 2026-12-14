# Estoq — Pedidos e Estoque

App de **controle de pedidos e estoque**, responsivo (desktop e mobile), instalável (PWA) e com contas sincronizadas entre dispositivos em tempo real.

**Stack:** Vite · React · TypeScript · Tailwind CSS v4 · Radix UI · Framer Motion · TanStack Query · React Router · Supabase (Auth, Postgres, Realtime, RLS, Storage) · Recharts · Zod + react-hook-form · vite-plugin-pwa · Vitest · Playwright.

---

## Sumário

1. [Rodar localmente](#1-rodar-localmente)
2. [Criar o projeto no Supabase](#2-criar-o-projeto-no-supabase)
3. [Rodar as migrações](#3-rodar-as-migrações)
4. [Variáveis de ambiente](#4-variáveis-de-ambiente)
5. [Login com Google e e-mails de autenticação](#5-login-com-google-e-e-mails-de-autenticação)
6. [Deploy no Netlify](#6-deploy-no-netlify)
7. [Testes e qualidade](#7-testes-e-qualidade)
8. [Como funciona (regras de negócio)](#8-como-funciona-regras-de-negócio)
9. [Segurança](#9-segurança)
10. [Design e tema](#10-design-e-tema)
11. [PWA](#11-pwa)
12. [Estrutura de pastas](#12-estrutura-de-pastas)

---

## 1. Rodar localmente

Requisitos: **Node 20+** (recomendado 22 — veja `.nvmrc`) e um projeto Supabase (seção 2).

```bash
npm install
cp .env.example .env      # preencha com os dados do seu projeto Supabase
npm run dev               # http://localhost:5173
```

Sem o `.env` preenchido o app mostra uma tela explicando o que falta (não quebra).

## 2. Criar o projeto no Supabase

1. Acesse <https://supabase.com/dashboard> → **New project**. Escolha nome, senha do banco e região (ex.: _South America – São Paulo_).
2. Quando o projeto estiver pronto, vá em **Project Settings → API** e copie:
   - **Project URL** → `VITE_SUPABASE_URL`
   - **anon / publishable key** → `VITE_SUPABASE_ANON_KEY`
   > ⚠️ **Nunca** use a `service_role` key no front-end nem a coloque neste repositório. Ela ignora todas as regras de RLS.
3. Em **Authentication → URL Configuration**:
   - _Site URL_: `http://localhost:5173` (depois troque pelo domínio de produção)
   - _Redirect URLs_: adicione `http://localhost:5173/**` e `https://SEU-SITE.netlify.app/**` (e seu domínio próprio).

## 3. Rodar as migrações

As migrações estão em `supabase/migrations/` e devem rodar **em ordem**:

| Arquivo                      | Conteúdo                                                                                                                                                                                                                                       |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `…0001_schema.sql`           | tabelas, índices, constraints, triggers (saldo só muda por movimentação, ledger imutável, número do pedido, último dono)                                                                                                                       |
| `…0002_functions.sql`        | funções de autorização (`is_member`, `has_role`), RPCs transacionais (`save_order`, `change_order_status`, `record_movement`, `count_stock`, `create_organization`, `accept_pending_invites`) e agregações (`dashboard_data`, `report_sales`…) |
| `…0003_rls.sql`              | Row Level Security de todas as tabelas (menor privilégio por papel)                                                                                                                                                                            |
| `…0004_storage_realtime.sql` | bucket `product-photos` + policies, publicação Realtime                                                                                                                                                                                        |

**Opção A — Supabase CLI (recomendada):**

```bash
npx supabase login
npx supabase link --project-ref SEU_PROJECT_REF
npx supabase db push
```

**Opção B — painel:** abra **SQL Editor** e cole/execute cada arquivo, na ordem acima.

**Dados de exemplo (somente desenvolvimento local):** `supabase/seed.sql` cria uma organização fictícia com usuário `demo@example.com` / `demo1234`. Ele roda automaticamente em `supabase db reset` (Supabase local). **Não execute em produção.**

## 4. Variáveis de ambiente

| Variável                 | Onde                    | Descrição                                    |
| ------------------------ | ----------------------- | -------------------------------------------- |
| `VITE_SUPABASE_URL`      | `.env` / painel Netlify | URL do projeto                               |
| `VITE_SUPABASE_ANON_KEY` | `.env` / painel Netlify | chave **anon** (pública; a proteção é a RLS) |

`.env` está no `.gitignore`. Só `.env.example` (sem valores reais) vai para o repositório.

## 5. Login com Google e e-mails de autenticação

- **Google:** Supabase → _Authentication → Providers → Google_. Crie credenciais OAuth no Google Cloud Console (tipo _Web_), use como _Authorized redirect URI_ a URL de callback exibida pelo Supabase, e cole _Client ID/Secret_ no Supabase.
- **Confirmação de e-mail / recuperação de senha:** funcionam com o SMTP padrão do Supabase (limitado a poucos e-mails/hora). Em produção configure um **SMTP próprio** em _Authentication → SMTP Settings_.
- **Convites de membros:** em _Configurações → Membros_ o admin informa e-mail + papel. Quando a pessoa criar conta (ou entrar) **com esse e-mail**, ela entra automaticamente na organização. O app **não envia o e-mail do convite** (isso exigiria uma Edge Function com `service_role`); compartilhe o link do app com a pessoa (há um botão "copiar link").

## 6. Deploy no Netlify

1. Suba este repositório no GitHub/GitLab/Bitbucket.
2. Netlify → **Add new site → Import an existing project** → escolha o repositório.
3. As configurações de build vêm do `netlify.toml` (conferir): _Build command_ `npm run build` · _Publish directory_ `dist`.
4. **Site configuration → Environment variables** → adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (escopo: _Builds_). Variáveis `VITE_*` são embutidas no build: **faça um novo deploy** sempre que mudá-las.
5. **Deploy.** O redirect SPA (`/* → /index.html 200`) já está no `netlify.toml`.
6. **Domínio:** _Domain management → Add a domain_ (ou use o `*.netlify.app`). HTTPS é automático.
7. Volte ao Supabase → _Authentication → URL Configuration_ e ajuste _Site URL_ e _Redirect URLs_ para o domínio final (senão login Google e recuperação de senha redirecionam errado).

Headers de segurança (CSP, `X-Content-Type-Options`, `Referrer-Policy`, HSTS, `Permissions-Policy`, `X-Frame-Options`) estão no `netlify.toml`. A CSP libera `https://*.supabase.co` / `wss://*.supabase.co`; se usar **domínio customizado no Supabase**, adicione-o em `connect-src` e `img-src`.

## 7. Testes e qualidade

```bash
npm run typecheck      # tsc
npm run lint           # ESLint
npm run format:check   # Prettier
npm test               # Vitest: regras de negócio, paleta/contraste AA, CSV
npm run test:db        # migrações + RLS + estoque + seed, em Postgres real (PGlite, sem Docker)
npm run test:smoke     # Playwright: todas as telas em 360/390/768/1024/1440px, sem scroll horizontal
npm run test:e2e       # Playwright: fluxo completo contra um Supabase real (veja abaixo)
npm run verify         # tudo, exceto o e2e real
```

- **`test:db`** valida, com dois usuários de organizações diferentes, que **um não enxerga nem escreve nos dados do outro**; que o operador não altera preço nem exclui; que o saldo só muda por movimentação; baixa/estorno atômicos; e as invariantes do seed.
- **`test:smoke`** roda o app contra um backend Supabase **simulado** (interceptação de rede, dados fictícios) e salva screenshots em `test-results/shots/`.
- **`test:e2e`** (`e2e/flow.spec.ts`) executa **criar produto → entrada → pedido → confirmar → saldo atualizado → cancelar → saldo estornado** no navegador. Precisa de um projeto Supabase **de teste** com as migrações aplicadas e um usuário já cadastrado:
  ```bash
  E2E_EMAIL=teste@example.com E2E_PASSWORD='***' npm run test:e2e
  ```

## 8. Como funciona (regras de negócio)

- **Multi-tenant:** toda tabela tem `org_id`; chaves estrangeiras compostas `(id, org_id)` impedem referenciar dados de outra organização.
- **Papéis**

  | Ação                                                                     | Operador |         Admin          | Dono |
  | ------------------------------------------------------------------------ | :------: | :--------------------: | :--: |
  | Ver tudo da organização                                                  |    ✅    |           ✅           |  ✅  |
  | Criar/editar clientes, criar pedidos, mudar status, movimentar estoque   |    ✅    |           ✅           |  ✅  |
  | Editar **preços/desconto** em pedidos (operador usa o preço do catálogo) |    ❌    |           ✅           |  ✅  |
  | Criar/editar **produtos**, categorias, unidades                          |    ❌    |           ✅           |  ✅  |
  | **Excluir** (produtos, clientes, pedidos rascunho/cancelado)             |    ❌    |           ✅           |  ✅  |
  | Convidar membros, alterar papéis                                         |    ❌    | ✅ (não mexe em donos) |  ✅  |

- **Estoque:** o saldo (`products.stock`) é **derivado** de `stock_movements` por trigger; o banco **recusa** qualquer `UPDATE` direto no saldo. Movimentações são imutáveis (erros se corrigem com ajuste) e sempre têm tipo, motivo, usuário e data. Entrada, saída, ajuste, devolução e perda são suportados; o inventário gera ajustes pela diferença da contagem.
- **Pedidos:** `rascunho → confirmado → em separação → enviado → entregue` (+ `cancelado` de qualquer etapa aberta).
  - **Confirmar** baixa o estoque; se faltar saldo a operação inteira falha (a menos que _Permitir estoque negativo_ esteja ligado nas Configurações).
  - **Cancelar** estorna o estoque reservado.
  - Itens só mudam enquanto é rascunho. Totais são recalculados **no banco** (`save_order`) com a mesma fórmula do front (`src/lib/business.ts`).
  - Histórico de alterações em `order_events`, exibido como linha do tempo.
- **Realtime:** mudanças em pedidos, itens, produtos, movimentações e clientes invalidam os caches em todos os aparelhos da organização (respeitando RLS). O indicador de sincronização mostra _sincronizado / sincronizando / offline_.
- **Impressão/PDF do pedido:** botão _Imprimir / PDF_ (usa o _print stylesheet_; escolha "Salvar como PDF").
- **Fuso horário:** relatórios e dashboard agrupam por dia em `America/Sao_Paulo`.

## 9. Segurança

- RLS ligada em **todas** as tabelas; escritas sensíveis (pedidos, itens, eventos, movimentações vinculadas a pedido) só pelas RPCs `SECURITY DEFINER`, que validam `auth.uid()` e o papel **dentro** da função. O front nunca é a única checagem.
- `anon` não tem acesso a nenhuma tabela. RPCs: `EXECUTE` só para `authenticated`.
- Entrada validada com Zod no front **e** `CHECK`/`FK`/`UNIQUE` no banco. Consultas só via SDK/RPC (parametrizadas). Nenhum `dangerouslySetInnerHTML`. Exportação CSV neutraliza _CSV injection_ (`=`, `+`, `-`, `@`).
- Nenhum segredo no repositório; só a chave `anon` no front.
- **Fotos de produtos:** o bucket `product-photos` é público para leitura (nomes de arquivo são UUIDs); apenas admin/dono da organização grava, no caminho `<org_id>/…`. Se precisar de fotos privadas, troque para bucket privado + URLs assinadas.

## 10. Design e tema

- Paleta gerada por `generatePalette(hue)` em `src/lib/palette.ts` (regra dos 30 segundos): principal HSB(H, 100, 70), destaque (H − 137,5°, 100, 95), claro (H, 38, 81) e escuro (H, 100, ≈27). `applyPalette()` escreve tudo como variáveis CSS (`--primary`, `--accent`, `--light-*`, `--dark-*`…).
- **Trocar a cor da marca:** _Configurações → Cor principal_ (ou `useUi.getState().setHue(140)`); toda a paleta e escalas são recalculadas. Contraste AA é verificado por testes (`palette.test.ts`) — limão sobre escuro ✔; sobre branco ✘, por isso o texto sobre o limão é sempre escuro.
- Raios, sombras, durações e easing são variáveis em `src/index.css` (`--radius`, `--shadow-*`, `--dur`…): mude ali para alterar o "toque" do produto inteiro.
- Navegação mobile: pílula flutuante translúcida que encolhe ao rolar, cresce em menu ("Mais"), indicador que acompanha o swipe entre abas, ícone animado na aba ativa, _long-press_ para atalhos, busca na zona do polegar que sobe com o teclado, título grande que encolhe, drawer lateral e _swipe_ da borda esquerda para voltar. `prefers-reduced-motion` é respeitado.

## 11. PWA

- `manifest.webmanifest` (nome, ícones 192/512 + _maskable_, `standalone`, cores), service worker com cache de assets, fallback offline e cache de leitura (rede primeiro) das consultas ao Supabase.
- Banner "Você está offline"; botão **Instalar app** em _Configurações_ (Android/desktop via `beforeinstallprompt`; no iOS: _Compartilhar → Adicionar à Tela de Início_).
- Ícones gerados do logo SVG (`public/favicon.svg`) com `npm run icons`.
- Escritas exigem conexão (não há fila offline de gravações).

## 12. Estrutura de pastas

```
src/
  components/{ui,layout}   primitives (shadcn-style/Radix), shell, navegação, busca global
  features/auth            login, cadastro, recuperação de senha, onboarding, contexto da organização
  pages/                   Dashboard, Orders, OrderForm, OrderDetail, Stock, QuickEntry, Inventory, Customers, Reports, Settings
  lib/                     business.ts (regras puras testadas), palette.ts, queries.ts, sync.tsx (realtime), csv.ts, format.ts
supabase/{migrations,seed.sql}
e2e/                       smoke visual (mock) + fluxo real
scripts/                   gen-icons.mjs, test-db.mjs
```
